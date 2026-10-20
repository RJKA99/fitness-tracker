import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { ExerciseModel } from '../models/Exercise.js';

export const exercisesRouter = Router();
exercisesRouter.use(requireAuth);

exercisesRouter.get('/', async (_req, res) => {
  const exercises = await ExerciseModel.find().sort({ name: 1 });
  res.json({ exercises });
});

exercisesRouter.post('/', async (req, res) => {
  const { name, category } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'name is required' });
  }
  const exercise = await ExerciseModel.create({ name: name.trim(), category, isCustom: true });
  res.status(201).json({ exercise });
});

exercisesRouter.delete('/:id', async (req, res) => {
  const deleted = await ExerciseModel.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Exercise not found' });
  res.status(204).send();
});
