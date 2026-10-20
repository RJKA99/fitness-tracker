import { Router } from 'express';
import { authenticate } from '../middleware/apiAuth.js';
import { StepEntryModel } from '../models/StepEntry.js';
import { startOfDay } from '../utils/dates.js';

export const stepEntriesRouter = Router();
stepEntriesRouter.use(authenticate);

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

// Upsert: one step entry per day. Requests authenticated with an API key
// (the iOS Shortcuts automation) are tagged as such instead of "manual".
stepEntriesRouter.put('/', async (req, res) => {
  const { date, steps } = req.body ?? {};
  if (!date || typeof steps !== 'number') {
    return res.status(400).json({ error: 'date and steps are required' });
  }
  const source = req.authMethod === 'apikey' ? 'healthkit_shortcut' : 'manual';
  const stepEntry = await StepEntryModel.findOneAndUpdate(
    { userId: req.userId, date: startOfDay(date) },
    { steps, source },
    { upsert: true, new: true }
  );
  res.json({ stepEntry });
});
