import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { WorkoutModel, WORKOUT_STATUSES, type Workout } from '../models/Workout.js';
import { ExerciseModel } from '../models/Exercise.js';
import { isValidDateString, startOfDay } from '../utils/dates.js';
import { computeProgressSummary } from '../utils/progressSummary.js';

interface NewRecord {
  exerciseId: string;
  exerciseName: string;
  metric: 'weight' | 'reps';
  value: number;
}

// Compares this workout's best set per exercise against every other 'done'
// workout that logged the same exercise, and flags anything that beats the
// prior best — surfaced as a small celebratory banner on the client. Only
// strength (weight) and bodyweight (reps) exercises get a record metric;
// cardio has no single "better" direction (more minutes/kcal isn't
// necessarily an achievement) so it's skipped.
async function computeNewRecords(userId: string, workout: Workout & { _id: Types.ObjectId }): Promise<NewRecord[]> {
  const exerciseIds = workout.entries.map((e) => e.exerciseId.toString());
  if (exerciseIds.length === 0) return [];

  const [exercises, priorWorkouts] = await Promise.all([
    ExerciseModel.find({ _id: { $in: exerciseIds } }),
    WorkoutModel.find({
      userId,
      status: 'done',
      _id: { $ne: workout._id },
      'entries.exerciseId': { $in: exerciseIds },
    }),
  ]);
  const exerciseById = new Map(exercises.map((e) => [e._id.toString(), e]));

  const records: NewRecord[] = [];
  for (const entry of workout.entries) {
    const exerciseId = entry.exerciseId.toString();
    const exercise = exerciseById.get(exerciseId);
    if (!exercise) continue;
    const metric: 'weight' | 'reps' | null =
      exercise.category === 'bodyweight' ? 'reps' : exercise.category === 'cardio' ? null : 'weight';
    if (!metric) continue;

    const valueOf = (s: { weightKg?: number | null; reps?: number | null }) =>
      (metric === 'weight' ? s.weightKg : s.reps) ?? 0;
    const newMax = Math.max(0, ...entry.sets.map(valueOf));
    if (newMax <= 0) continue;

    let priorMax = 0;
    for (const pw of priorWorkouts) {
      const pe = pw.entries.find((e) => e.exerciseId.toString() === exerciseId);
      if (!pe) continue;
      for (const s of pe.sets) priorMax = Math.max(priorMax, valueOf(s));
    }
    if (priorMax > 0 && newMax > priorMax) {
      records.push({ exerciseId, exerciseName: exercise.name, metric, value: newMax });
    }
  }
  return records;
}

type EntryInput = { exerciseId: unknown; sets?: Record<string, unknown>[] };

// A finished workout shouldn't keep the blank 0/0 placeholder sets the form
// adds by default — they show up as zeros in progress charts. Drops empty
// sets, then entries left with none.
function withoutEmptySets(entries: EntryInput[]): EntryInput[] {
  const isEmpty = (s: Record<string, unknown>) => !s.weightKg && !s.reps && !s.minutes && !s.kcal;
  return entries
    .map((e) => ({ ...e, sets: (e.sets ?? []).filter((s) => !isEmpty(s)) }))
    .filter((e) => e.sets.length > 0);
}

export const workoutsRouter = Router();
workoutsRouter.use(requireAuth);

workoutsRouter.get('/', async (req, res) => {
  const { from, to } = req.query;
  if ((from !== undefined && !isValidDateString(from)) || (to !== undefined && !isValidDateString(to))) {
    return res.status(400).json({ error: 'from and to must be valid dates' });
  }
  const filter: Record<string, unknown> = { userId: req.userId };
  if (typeof from === 'string' || typeof to === 'string') {
    filter.date = {
      ...(typeof from === 'string' ? { $gte: new Date(from) } : {}),
      ...(typeof to === 'string' ? { $lte: new Date(to) } : {}),
    };
  }
  const workouts = await WorkoutModel.find(filter).sort({ date: -1 });
  res.json({ workouts });
});

// Must come before GET /:id so "next" isn't captured as an :id param.
workoutsRouter.get('/next', async (req, res) => {
  const workout = await WorkoutModel.findOne({
    userId: req.userId,
    status: 'planned',
    date: { $gte: startOfDay(new Date()) },
  }).sort({ date: 1 });
  res.json({ workout: workout ?? null });
});

// Must come before GET /:id for the same reason as /next above. Powers the
// /kehitys progress page: one exercise's sets across every logged workout,
// in chronological order, without shipping whole workout documents.
workoutsRouter.get('/history', async (req, res) => {
  const { exerciseId } = req.query;
  if (typeof exerciseId !== 'string' || !Types.ObjectId.isValid(exerciseId)) {
    return res.status(400).json({ error: 'exerciseId (valid id) is required' });
  }
  const workouts = await WorkoutModel.find({
    userId: req.userId,
    status: 'done',
    'entries.exerciseId': exerciseId,
  }).sort({ date: 1 });
  const history = workouts.map((w) => ({
    date: w.date,
    sets: w.entries.find((e) => e.exerciseId.toString() === exerciseId)?.sets ?? [],
  }));
  res.json({ history });
});

// Must come before GET /:id as well. Powers the overall progress card on
// /kehitys: a combined weight×reps (or reps / cardio) trend per exercise
// plus a weighted overall rate — see utils/progress.ts for the method.
workoutsRouter.get('/progress', async (req, res) => {
  res.json(await computeProgressSummary(req.userId!));
});

// Must come before GET /:id too. The most recent done sets per exercise
// ("Viimeksi 80 × 10, 10, 9" on the workout screen), excluding the workout
// being edited.
workoutsRouter.get('/last-results', async (req, res) => {
  const ids = typeof req.query.exerciseIds === 'string' ? req.query.exerciseIds.split(',') : [];
  const validIds = ids.filter((id) => Types.ObjectId.isValid(id)).slice(0, 30);
  const exclude = typeof req.query.exclude === 'string' && Types.ObjectId.isValid(req.query.exclude) ? req.query.exclude : null;
  const workouts = await WorkoutModel.find({
    userId: req.userId,
    status: 'done',
    'entries.exerciseId': { $in: validIds },
    ...(exclude ? { _id: { $ne: exclude } } : {}),
  })
    .sort({ date: -1 })
    .limit(60);
  const results: Record<string, { date: Date; sets: unknown[] }> = {};
  for (const w of workouts) {
    for (const e of w.entries) {
      const id = e.exerciseId.toString();
      if (validIds.includes(id) && !results[id] && e.sets.length > 0) results[id] = { date: w.date, sets: e.sets };
    }
  }
  res.json({ results });
});

workoutsRouter.get('/:id', async (req, res) => {
  const workout = await WorkoutModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!workout) return res.status(404).json({ error: 'Workout not found' });
  res.json({ workout });
});

workoutsRouter.post('/', async (req, res) => {
  const { date, name, entries, status } = req.body ?? {};
  if (!isValidDateString(date) || !Array.isArray(entries)) {
    return res.status(400).json({ error: 'date (valid date string) and entries are required' });
  }
  if (status !== undefined && !WORKOUT_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'invalid status' });
  }
  const isDone = (status ?? 'done') === 'done';
  const cleanEntries = isDone ? withoutEmptySets(entries) : entries;
  if (isDone && cleanEntries.length === 0) {
    return res.status(400).json({ error: 'Treenissä ei ole kirjattuja sarjoja' });
  }
  const workout = await WorkoutModel.create({
    userId: req.userId,
    date: new Date(date),
    name: typeof name === 'string' ? name.trim() : undefined,
    entries: cleanEntries,
    ...(status ? { status } : {}),
  });
  res.status(201).json({ workout });
});

workoutsRouter.patch('/:id', async (req, res) => {
  const { name, entries, status } = req.body ?? {};
  if (entries !== undefined && !Array.isArray(entries)) {
    return res.status(400).json({ error: 'entries must be an array' });
  }
  if (status !== undefined && !WORKOUT_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'invalid status' });
  }

  const existing = await WorkoutModel.findOne({ _id: req.params.id, userId: req.userId }).select('status entries');
  if (!existing) return res.status(404).json({ error: 'Workout not found' });

  // On the planned -> done transition the stored entries get the same
  // empty-set cleanup as submitted ones, and an empty result is refused —
  // otherwise "mark done" on an untouched plan saves an empty workout.
  const becomesDone = existing.status !== 'done' && status === 'done';
  const finalEntries =
    entries !== undefined
      ? (status ?? existing.status) === 'done'
        ? withoutEmptySets(entries)
        : entries
      : becomesDone
        ? withoutEmptySets(existing.toObject().entries as unknown as EntryInput[])
        : undefined;
  if (becomesDone && finalEntries?.length === 0) {
    return res.status(400).json({ error: 'Treenissä ei ole kirjattuja sarjoja' });
  }

  const workout = await WorkoutModel.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    {
      ...(typeof name === 'string' ? { name: name.trim() } : {}),
      ...(finalEntries !== undefined ? { entries: finalEntries } : {}),
      ...(status !== undefined ? { status } : {}),
    },
    { new: true }
  );
  if (!workout) return res.status(404).json({ error: 'Workout not found' });

  // Only check for PRs on the actual planned->done transition, not on every
  // edit of an already-finished workout (which would re-flag old numbers
  // as "new" every time the entries are touched).
  const newRecords =
    existing.status !== 'done' && workout.status === 'done' ? await computeNewRecords(req.userId!, workout) : [];

  res.json({ workout, newRecords });
});

workoutsRouter.delete('/:id', async (req, res) => {
  const deleted = await WorkoutModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Workout not found' });
  res.status(204).send();
});
