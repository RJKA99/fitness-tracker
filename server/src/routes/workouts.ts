import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { WorkoutModel } from '../models/Workout.js';

export const workoutsRouter = Router();
workoutsRouter.use(requireAuth);

workoutsRouter.get('/', async (req, res) => {
  const { from, to } = req.query;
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

workoutsRouter.post('/', async (req, res) => {
  const { date, entries } = req.body ?? {};
  if (!date || !Array.isArray(entries)) {
    return res.status(400).json({ error: 'date and entries are required' });
  }
  const workout = await WorkoutModel.create({ userId: req.userId, date: new Date(date), entries });
  res.status(201).json({ workout });
});

workoutsRouter.delete('/:id', async (req, res) => {
  const deleted = await WorkoutModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Workout not found' });
  res.status(204).send();
});
