import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { StepEntryModel } from '../models/StepEntry.js';
import { startOfDay } from '../utils/dates.js';

export const stepEntriesRouter = Router();
stepEntriesRouter.use(requireAuth);

stepEntriesRouter.get('/', async (req, res) => {
  const { from, to } = req.query;
  const filter: Record<string, unknown> = { userId: req.userId };
  if (typeof from === 'string' || typeof to === 'string') {
    filter.date = {
      ...(typeof from === 'string' ? { $gte: startOfDay(from) } : {}),
      ...(typeof to === 'string' ? { $lte: startOfDay(to) } : {}),
    };
  }
  const stepEntries = await StepEntryModel.find(filter).sort({ date: -1 });
  res.json({ stepEntries });
});

// Upsert: one step entry per day.
stepEntriesRouter.put('/', async (req, res) => {
  const { date, steps } = req.body ?? {};
  if (!date || typeof steps !== 'number') {
    return res.status(400).json({ error: 'date and steps are required' });
  }
  const stepEntry = await StepEntryModel.findOneAndUpdate(
    { userId: req.userId, date: startOfDay(date) },
    { steps, source: 'manual' },
    { upsert: true, new: true }
  );
  res.json({ stepEntry });
});
