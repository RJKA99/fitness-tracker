import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { FoodModel } from '../models/Food.js';

export const foodsRouter = Router();
foodsRouter.use(requireAuth);

// Escapes regex metacharacters so a search containing e.g. "(" or "*"
// (common in food names like brand parentheticals) doesn't crash the
// fallback $regex query with an invalid-pattern error.
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const OFF_USER_AGENT = 'fitness-tracker (personal use, https://fitness.robinkarlsson.fi)';

foodsRouter.get('/favorites', async (_req, res) => {
  const foods = await FoodModel.find({ isFavorite: true }).sort({ name: 1 });
  res.json({ foods });
});

// Creates a food entirely by hand, for anything neither Fineli nor Open
// Food Facts has.
foodsRouter.post('/', async (req, res) => {
  const { name, kcal, proteinG, carbsG, fatG } = req.body ?? {};
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    [kcal, proteinG, carbsG, fatG].some((n) => typeof n !== 'number')
  ) {
    return res.status(400).json({ error: 'name, kcal, proteinG, carbsG and fatG are required' });
  }
  const _id = new Types.ObjectId();
  const food = await FoodModel.create({
    _id,
    source: 'manual',
    sourceId: _id.toString(),
    name: name.trim(),
    kcal,
    proteinG,
    carbsG,
    fatG,
  });
  res.status(201).json({ food });
});

foodsRouter.patch('/:id', async (req, res) => {
  const { isFavorite } = req.body ?? {};
  if (typeof isFavorite !== 'boolean') {
    return res.status(400).json({ error: 'isFavorite (boolean) is required' });
  }
  const food = await FoodModel.findByIdAndUpdate(req.params.id, { isFavorite }, { new: true });
  if (!food) return res.status(404).json({ error: 'Food not found' });
  res.json({ food });
});

// Searches the locally-imported Fineli dataset plus any Open Food Facts
// products looked up by barcode before (see /barcode/:code below).
// $text handles multi-word queries regardless of word order, ranked by
// relevance; falls back to the old substring match for partial-word
// type-ahead, since $text only matches whole tokens.
foodsRouter.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) return res.json({ foods: [] });

  let foods = await FoodModel.find(
    { $text: { $search: q } },
    { score: { $meta: 'textScore' } }
  )
    .sort({ score: { $meta: 'textScore' } })
    .limit(20);

  if (foods.length === 0) {
    foods = await FoodModel.find({ name: { $regex: escapeRegex(q), $options: 'i' } })
      .limit(20)
      .sort({ name: 1 });
  }

  res.json({ foods });
});

// Looks up a product by EAN/UPC barcode, caching the result locally so
// repeat scans and future text search don't need Open Food Facts again.
foodsRouter.get('/barcode/:code', async (req, res) => {
  const code = req.params.code.trim();
  if (!/^\d{6,14}$/.test(code)) {
    return res.status(400).json({ error: 'invalid barcode' });
  }

  const existing = await FoodModel.findOne({ barcode: code });
  if (existing) return res.json({ food: existing });

  const offRes = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,nutriments`,
    { headers: { 'User-Agent': OFF_USER_AGENT } }
  );
  const offData = (await offRes.json()) as {
    status?: number;
    product?: { product_name?: string; nutriments?: Record<string, number> };
  };

  if (!offData.product || offData.status === 0) {
    return res.status(404).json({ error: 'Tuotetta ei löytynyt' });
  }

  const n = offData.product.nutriments ?? {};
  const food = await FoodModel.findOneAndUpdate(
    { barcode: code },
    {
      source: 'openfoodfacts',
      sourceId: code,
      barcode: code,
      name: offData.product.product_name?.trim() || `Tuntematon tuote (${code})`,
      kcal: n['energy-kcal_100g'] ?? 0,
      proteinG: n['proteins_100g'] ?? 0,
      carbsG: n['carbohydrates_100g'] ?? 0,
      fatG: n['fat_100g'] ?? 0,
    },
    { upsert: true, new: true }
  );

  res.json({ food });
});
