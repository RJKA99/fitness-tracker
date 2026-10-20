import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { WeightEntryModel } from '../models/WeightEntry.js';
import { isValidDateString, startOfDay } from '../utils/dates.js';

export const weightEntriesRouter = Router();
weightEntriesRouter.use(requireAuth);

weightEntriesRouter.get('/', async (req, res) => {
  const { from, to } = req.query;
  if ((from !== undefined && !isValidDateString(from)) || (to !== undefined && !isValidDateString(to))) {
    return res.status(400).json({ error: 'from and to must be valid dates' });
  }
  const filter: Record<string, unknown> = { userId: req.userId };
  if (typeof from === 'string' || typeof to === 'string') {
    filter.date = {
      ...(typeof from === 'string' ? { $gte: startOfDay(from) } : {}),
      ...(typeof to === 'string' ? { $lte: startOfDay(to) } : {}),
    };
  }
  const weightEntries = await WeightEntryModel.find(filter).sort({ date: -1 });
  res.json({ weightEntries });
});

// Upsert: one weight entry per day.
weightEntriesRouter.put('/', async (req, res) => {
  const { date, weightKg } = req.body ?? {};
  if (!isValidDateString(date) || typeof weightKg !== 'number') {
    return res.status(400).json({ error: 'date (valid date string) and weightKg (number) are required' });
  }
  const weightEntry = await WeightEntryModel.findOneAndUpdate(
    { userId: req.userId, date: startOfDay(date) },
    { weightKg },
    { upsert: true, new: true }
  );
  res.json({ weightEntry });
});
