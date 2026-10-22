import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { SupplementEntryModel } from '../models/SupplementEntry.js';
import { isValidDateString } from '../utils/dates.js';

export const supplementEntriesRouter = Router();
supplementEntriesRouter.use(requireAuth);

supplementEntriesRouter.get('/', async (req, res) => {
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
  const supplementEntries = await SupplementEntryModel.find(filter).sort({ date: -1, createdAt: -1 });
  res.json({ supplementEntries });
});

supplementEntriesRouter.post('/', async (req, res) => {
  const { date, name, amount, unit } = req.body ?? {};
  if (!isValidDateString(date) || typeof name !== 'string' || !name.trim() || typeof amount !== 'number' || amount < 0) {
    return res.status(400).json({ error: 'date (valid date string), name and amount (number) are required' });
  }
  if (typeof unit !== 'string' || !unit.trim()) {
    return res.status(400).json({ error: 'unit is required' });
  }
  const supplementEntry = await SupplementEntryModel.create({
    userId: req.userId,
    date: new Date(date),
    name: name.trim(),
    amount,
    unit: unit.trim(),
  });
  res.status(201).json({ supplementEntry });
});

supplementEntriesRouter.delete('/:id', async (req, res) => {
  const deleted = await SupplementEntryModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!deleted) return res.status(404).json({ error: 'Supplement entry not found' });
  res.status(204).send();
});
