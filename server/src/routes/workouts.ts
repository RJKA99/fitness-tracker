import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { WorkoutModel, WORKOUT_STATUSES } from '../models/Workout.js';
import { isValidDateString, startOfDay } from '../utils/dates.js';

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
  const workout = await WorkoutModel.create({
    userId: req.userId,
    date: new Date(date),
    name: typeof name === 'string' ? name.trim() : undefined,
    entries,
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
  const workout = await WorkoutModel.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    {
      ...(typeof name === 'string' ? { name: name.trim() } : {}),
      ...(entries !== undefined ? { entries } : {}),
      ...(status !== undefined ? { status } : {}),
    },
    { new: true }
  );
  if (!workout) return res.status(404).json({ error: 'Workout not found' });
  res.json({ workout });
});

workoutsRouter.delete('/:id', async (req, res) => {
  const deleted = await WorkoutModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Workout not found' });
  res.status(204).send();
});
