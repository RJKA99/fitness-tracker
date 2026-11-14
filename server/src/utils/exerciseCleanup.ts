import { Types } from 'mongoose';
import { ExerciseModel } from '../models/Exercise.js';
import { WorkoutModel } from '../models/Workout.js';
import { WorkoutTemplateModel } from '../models/WorkoutTemplate.js';

// Merges exercises whose names differ only by case/whitespace — repointing
// every workout entry and template to one surviving copy, so an exercise's
// history isn't split across duplicates — then removes seeded exercises that
// no workout or template has ever used. Runs server-side (via the admin
// panel) because the production MONGODB_URI is a write-only Vercel
// "Sensitive" env var, same reason as /api/admin/claim. With apply=false
// it only reports; with apply=true it also returns a backup of every
// document it changed or deleted.

const normalize = (name: string) => name.trim().toLocaleLowerCase('fi').replace(/\s+/g, ' ');

export async function cleanupExercises(apply: boolean) {
  const [exercises, workouts, templates] = await Promise.all([
    ExerciseModel.find().lean(),
    WorkoutModel.find().lean(),
    WorkoutTemplateModel.find().lean(),
  ]);

  const usage = new Map<string, number>();
  const bump = (id: Types.ObjectId) => usage.set(id.toString(), (usage.get(id.toString()) ?? 0) + 1);
  for (const w of workouts) for (const e of w.entries) bump(e.exerciseId);
  for (const t of templates) for (const id of t.exerciseIds) bump(id);
  const used = (id: Types.ObjectId) => usage.get(id.toString()) ?? 0;

  const groups = new Map<string, typeof exercises>();
  for (const ex of exercises) {
    const key = normalize(ex.name);
    groups.set(key, [...(groups.get(key) ?? []), ex]);
  }

  const report: string[] = [];
  // duplicate id -> surviving id
  const remap = new Map<string, Types.ObjectId>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    // Keep the most-used copy; ties go to the seeded one, then the oldest.
    const [keep, ...dupes] = [...group].sort(
      (a, b) =>
        used(b._id) - used(a._id) ||
        Number(a.isCustom) - Number(b.isCustom) ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const merged = dupes.reduce((n, d) => n + used(d._id), 0);
    report.push(`Yhdistä ${dupes.length}× "${keep.name}" (${merged} käyttökertaa siirtyy)`);
    for (const d of dupes) remap.set(d._id.toString(), keep._id);
  }

  const unused = exercises.filter((ex) => !ex.isCustom && used(ex._id) === 0 && !remap.has(ex._id.toString()));
  for (const ex of unused) report.push(`Poista käyttämätön "${ex.name}"`);

  const touchedWorkouts = workouts.filter((w) => w.entries.some((e) => remap.has(e.exerciseId.toString())));
  const touchedTemplates = templates.filter((t) => t.exerciseIds.some((id) => remap.has(id.toString())));

  if (!apply) return { report, applied: false };

  for (const w of touchedWorkouts) {
    const entries = w.entries.map((e) => ({ ...e, exerciseId: remap.get(e.exerciseId.toString()) ?? e.exerciseId }));
    await WorkoutModel.updateOne({ _id: w._id }, { $set: { entries } });
  }
  for (const t of touchedTemplates) {
    const seen = new Set<string>();
    const exerciseIds = t.exerciseIds
      .map((id) => remap.get(id.toString()) ?? id)
      .filter((id) => !seen.has(id.toString()) && seen.add(id.toString()));
    await WorkoutTemplateModel.updateOne({ _id: t._id }, { $set: { exerciseIds } });
  }
  const toDelete = [...remap.keys(), ...unused.map((ex) => ex._id.toString())];
  await ExerciseModel.deleteMany({ _id: { $in: toDelete } });

  return {
    report,
    applied: true,
    backup: { exercises, workouts: touchedWorkouts, templates: touchedTemplates },
  };
}
