import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { WorkoutTemplateModel } from '../models/WorkoutTemplate.js';

export const workoutTemplatesRouter = Router();
workoutTemplatesRouter.use(requireAuth);

workoutTemplatesRouter.get('/', async (req, res) => {
  const templates = await WorkoutTemplateModel.find({ userId: req.userId }).sort({ name: 1 });
  res.json({ templates });
});

workoutTemplatesRouter.post('/', async (req, res) => {
  const { name, exerciseIds } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || !Array.isArray(exerciseIds) || exerciseIds.length === 0) {
    return res.status(400).json({ error: 'name and a non-empty exerciseIds array are required' });
  }
  const template = await WorkoutTemplateModel.create({ userId: req.userId, name: name.trim(), exerciseIds });
  res.status(201).json({ template });
});

workoutTemplatesRouter.delete('/:id', async (req, res) => {
  const deleted = await WorkoutTemplateModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Template not found' });
  res.status(204).send();
});
