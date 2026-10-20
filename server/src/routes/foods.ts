import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { FoodModel } from '../models/Food.js';

export const foodsRouter = Router();
foodsRouter.use(requireAuth);

// Searches the locally-imported Fineli dataset (see src/scripts/importFood.ts) —
// fineli.fi itself can't be queried live, see that script's header comment.
foodsRouter.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) return res.json({ foods: [] });

  const foods = await FoodModel.find({ name: { $regex: q, $options: 'i' } })
    .limit(20)
    .sort({ name: 1 });
  res.json({ foods });
});
