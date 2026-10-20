import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { FoodEntryModel } from '../models/FoodEntry.js';
import { isValidDateString } from '../utils/dates.js';

export const foodEntriesRouter = Router();
foodEntriesRouter.use(requireAuth);

foodEntriesRouter.get('/', async (req, res) => {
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
  const foodEntries = await FoodEntryModel.find(filter).sort({ date: -1 });
  res.json({ foodEntries });
});

foodEntriesRouter.post('/', async (req, res) => {
  const { date, source, sourceId, name, quantityGrams, per100g, mealTemplateId, mealName } = req.body ?? {};
  if (!isValidDateString(date) || !sourceId || !name || typeof quantityGrams !== 'number' || !per100g) {
    return res.status(400).json({ error: 'date (valid date string), sourceId, name, quantityGrams and per100g are required' });
  }
  const foodEntry = await FoodEntryModel.create({
    userId: req.userId,
    date: new Date(date),
    source: source ?? 'fineli',
    sourceId,
    name,
    quantityGrams,
    mealTemplateId: mealTemplateId || undefined,
    mealName: mealName || undefined,
    per100g,
  });
  res.status(201).json({ foodEntry });
});

foodEntriesRouter.delete('/:id', async (req, res) => {
  const deleted = await FoodEntryModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Food entry not found' });
  res.status(204).send();
});
