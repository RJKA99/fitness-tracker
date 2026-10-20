import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { MealTemplateModel } from '../models/MealTemplate.js';

export const mealTemplatesRouter = Router();
mealTemplatesRouter.use(requireAuth);

mealTemplatesRouter.get('/', async (req, res) => {
  const templates = await MealTemplateModel.find({ userId: req.userId }).sort({ name: 1 });
  res.json({ templates });
});

mealTemplatesRouter.post('/', async (req, res) => {
  const { name, items } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'name and a non-empty items array are required' });
  }
  const template = await MealTemplateModel.create({ userId: req.userId, name: name.trim(), items });
  res.status(201).json({ template });
});

mealTemplatesRouter.delete('/:id', async (req, res) => {
  const deleted = await MealTemplateModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Template not found' });
  res.status(204).send();
});
