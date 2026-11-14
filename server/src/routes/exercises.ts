import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { ExerciseModel } from '../models/Exercise.js';
import { WorkoutModel } from '../models/Workout.js';
import { WorkoutTemplateModel } from '../models/WorkoutTemplate.js';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
  // Same name (ignoring case/extra spaces) already exists → reuse it rather
  // than creating a duplicate that would split the exercise's history.
  const normalized = name.trim().replace(/\s+/g, ' ');
  const existing = await ExerciseModel.findOne({
    name: { $regex: `^\\s*${escapeRegex(normalized).replace(/ /g, '\\s+')}\\s*$`, $options: 'i' },
  });
  if (existing) return res.json({ exercise: existing });
  const exercise = await ExerciseModel.create({ name: normalized, category, isCustom: true });
  res.status(201).json({ exercise });
});

exercisesRouter.delete('/:id', async (req, res) => {
  // The catalog is shared and workouts reference exercises by id, so
  // deleting a used one would orphan every logged set of it (blank names,
  // missing progress history). Only never-used exercises can go.
  const [inWorkouts, inTemplates] = await Promise.all([
    WorkoutModel.exists({ 'entries.exerciseId': req.params.id }),
    WorkoutTemplateModel.exists({ exerciseIds: req.params.id }),
  ]);
  if (inWorkouts || inTemplates) {
    return res.status(409).json({ error: 'Liikettä on käytetty treeneissä, joten sitä ei voi poistaa' });
  }
  const deleted = await ExerciseModel.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Exercise not found' });
  res.status(204).send();
});
