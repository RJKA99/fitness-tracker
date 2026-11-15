import { randomUUID } from 'crypto';
import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { PlanModel } from '../models/Plan.js';
import { ExerciseAliasModel } from '../models/ExerciseAlias.js';
import { ExerciseModel, EXERCISE_CATEGORIES } from '../models/Exercise.js';
import { WorkoutModel } from '../models/Workout.js';
import { isValidDateString, startOfDay } from '../utils/dates.js';
import { formatPlanText, parsePlanText, type ParsedPlan } from '../utils/planFormat.js';
import { matchExercise, normalizeExerciseName } from '../utils/exerciseMatch.js';
import { buildPlanPrompt } from '../utils/planPrompt.js';

// Workout plans — see docs/workout-plans-spec.md.
export const plansRouter = Router();
plansRouter.use(requireAuth);

const DAY_MS = 86_400_000;
const MAX_TEXT = 20_000;

async function loadMatchContext(userId: string) {
  const [catalog, aliases] = await Promise.all([
    ExerciseModel.find().select('name'),
    ExerciseAliasModel.find({ userId }),
  ]);
  return {
    catalog: catalog.map((e) => ({ _id: e._id.toString(), name: e.name })),
    aliases: new Map(aliases.map((a) => [a.alias, a.exerciseId.toString()])),
  };
}

function uniqueExercises(plan: ParsedPlan) {
  const byName = new Map<string, ParsedPlan['workouts'][number]['exercises'][number]>();
  for (const w of plan.workouts) for (const e of w.exercises) {
    const key = normalizeExerciseName(e.name);
    if (!byName.has(key)) byName.set(key, e);
  }
  return byName;
}

// Rotation (spec §7): when each plan workout was last done — by plan link
// or by the same name (so manually created workouts count too) — ordered
// with never-done first (plan order), then the longest-ago first.
async function nextUp(userId: string, plan: { _id: Types.ObjectId; workouts: { key: string; name: string }[] }, today: Date) {
  const done = await WorkoutModel.find({ userId, status: 'done' }).select('date name planId planWorkoutKey').sort({ date: -1 });
  return plan.workouts
    .map((pw, order) => {
      const norm = normalizeExerciseName(pw.name);
      const last = done.find(
        (w) =>
          (w.planId?.equals(plan._id) && w.planWorkoutKey === pw.key) ||
          (w.name && normalizeExerciseName(w.name) === norm)
      );
      return {
        key: pw.key,
        name: pw.name,
        order,
        lastDoneAt: last?.date ?? null,
        daysSince: last ? Math.max(0, Math.round((today.getTime() - startOfDay(last.date).getTime()) / DAY_MS)) : null,
      };
    })
    .sort((a, b) => {
      if (a.daysSince === null || b.daysSince === null) {
        return a.daysSince === b.daysSince ? a.order - b.order : a.daysSince === null ? -1 : 1;
      }
      return b.daysSince - a.daysSince || a.order - b.order;
    });
}

plansRouter.get('/active', async (req, res) => {
  const today = startOfDay(isValidDateString(req.query.today) ? req.query.today : new Date());
  const plan = await PlanModel.findOne({ userId: req.userId, status: 'active' });
  if (!plan) return res.json({ plan: null, nextUp: [] });
  res.json({ plan, nextUp: await nextUp(req.userId!, plan, today) });
});

plansRouter.get('/', async (req, res) => {
  const plans = await PlanModel.find({ userId: req.userId, status: 'archived' })
    .select('name startedAt endedAt durationWeeks workouts.name')
    .sort({ startedAt: -1 });
  res.json({ plans });
});

plansRouter.get('/prompt', async (req, res) => {
  res.json({ prompt: await buildPlanPrompt(req.userId!) });
});

// Preview: parse + exercise matching, no writes.
plansRouter.post('/parse', async (req, res) => {
  const { text } = req.body ?? {};
  if (typeof text !== 'string' || text.length > MAX_TEXT) {
    return res.status(400).json({ error: `text (max ${MAX_TEXT} merkkiä) vaaditaan` });
  }
  const { plan, errors } = parsePlanText(text);
  if (!plan) return res.json({ plan: null, errors, matches: [] });
  const { catalog, aliases } = await loadMatchContext(req.userId!);
  const matches = [...uniqueExercises(plan).values()].map((e) => matchExercise(e.name, e, catalog, aliases));
  res.json({ plan, errors, matches });
});

// Import + activate. `mappings` resolves every name that isn't an exact or
// alias match: an existing exercise id, or { create: category }.
plansRouter.post('/', async (req, res) => {
  const { text, mappings } = req.body ?? {};
  if (typeof text !== 'string' || text.length > MAX_TEXT) {
    return res.status(400).json({ error: `text (max ${MAX_TEXT} merkkiä) vaaditaan` });
  }
  const { plan, errors } = parsePlanText(text);
  if (!plan || errors.length) return res.status(400).json({ error: 'Ohjelmassa on virheitä', errors });
  const maps = (mappings && typeof mappings === 'object' ? mappings : {}) as Record<string, unknown>;

  const { catalog, aliases } = await loadMatchContext(req.userId!);
  const resolved = new Map<string, string>();
  const toCreate: { key: string; name: string; category: string }[] = [];
  const unresolved: string[] = [];
  for (const [key, e] of uniqueExercises(plan)) {
    const match = matchExercise(e.name, e, catalog, aliases);
    if (match.exerciseId) {
      resolved.set(key, match.exerciseId);
      continue;
    }
    const choice = maps[key];
    if (typeof choice === 'string' && catalog.some((c) => c._id === choice)) {
      resolved.set(key, choice);
    } else if (
      choice &&
      typeof choice === 'object' &&
      EXERCISE_CATEGORIES.includes((choice as { create?: string }).create as (typeof EXERCISE_CATEGORIES)[number])
    ) {
      toCreate.push({ key, name: e.name.trim().replace(/\s+/g, ' '), category: (choice as { create: string }).create });
    } else {
      unresolved.push(e.name);
    }
  }
  if (unresolved.length) {
    return res.status(400).json({ error: `Valitse liike näille: ${unresolved.join(', ')}`, unresolved });
  }

  const nameById = new Map(catalog.map((c) => [c._id, c.name]));
  for (const c of toCreate) {
    const created = await ExerciseModel.create({ name: c.name, category: c.category, isCustom: true });
    resolved.set(c.key, created._id.toString());
    nameById.set(created._id.toString(), created.name);
  }
  // Remember confirmed mappings so the same wording matches next time.
  for (const [key, choice] of Object.entries(maps)) {
    if (typeof choice === 'string' && resolved.get(key) === choice) {
      await ExerciseAliasModel.updateOne(
        { userId: req.userId, alias: key },
        { $set: { exerciseId: choice } },
        { upsert: true }
      );
    }
  }

  await PlanModel.updateMany({ userId: req.userId, status: 'active' }, { status: 'archived', endedAt: new Date() });
  const created = await PlanModel.create({
    userId: req.userId,
    name: plan.name,
    notes: plan.notes,
    durationWeeks: plan.durationWeeks,
    pace: plan.pace,
    sourceText: text,
    workouts: plan.workouts.map((w) => ({
      key: randomUUID().slice(0, 8),
      name: w.name,
      note: w.note,
      exercises: w.exercises.map((e) => {
        const exerciseId = resolved.get(normalizeExerciseName(e.name))!;
        return {
          exerciseId,
          // The catalog's name, not the AI's wording, so exports and the
          // next prompt use names that match exactly.
          name: nameById.get(exerciseId) ?? e.name,
          core: e.core,
          sets: e.sets,
          repsMin: e.repsMin,
          repsMax: e.repsMax,
          weightKg: e.weightKg,
          minutes: e.minutes,
          note: e.note,
        };
      }),
    })),
  });
  res.status(201).json({ plan: created, createdExercises: toCreate.length });
});

plansRouter.post('/:id/archive', async (req, res) => {
  const plan = await PlanModel.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId, status: 'active' },
    { status: 'archived', endedAt: new Date() },
    { new: true }
  );
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  res.json({ plan });
});

plansRouter.get('/:id/export', async (req, res) => {
  const plan = await PlanModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  res.type('text/plain').send(formatPlanText(plan.toObject() as unknown as ParsedPlan));
});

// "Aloita": a planned Workout for today from one plan workout, targets
// snapshotted beside empty sets. Tapping it again the same day reopens
// the same workout instead of creating a duplicate.
plansRouter.post('/:id/start', async (req, res) => {
  const { workoutKey, date } = req.body ?? {};
  if (typeof workoutKey !== 'string' || !isValidDateString(date)) {
    return res.status(400).json({ error: 'workoutKey and date are required' });
  }
  const plan = await PlanModel.findOne({ _id: req.params.id, userId: req.userId, status: 'active' });
  const pw = plan?.workouts.find((w) => w.key === workoutKey);
  if (!plan || !pw) return res.status(404).json({ error: 'Plan workout not found' });

  const day = startOfDay(date);
  const existing = await WorkoutModel.findOne({
    userId: req.userId,
    planId: plan._id,
    planWorkoutKey: workoutKey,
    status: 'planned',
    date: day,
  });
  if (existing) return res.json({ workout: existing });

  const workout = await WorkoutModel.create({
    userId: req.userId,
    date: day,
    name: pw.name,
    status: 'planned',
    planId: plan._id,
    planWorkoutKey: workoutKey,
    entries: pw.exercises.map((e) => ({
      exerciseId: e.exerciseId,
      sets: [],
      target: { sets: e.sets, repsMin: e.repsMin, repsMax: e.repsMax, weightKg: e.weightKg, minutes: e.minutes },
      optional: !e.core,
    })),
  });
  res.status(201).json({ workout });
});
