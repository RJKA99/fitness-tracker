import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { FoodModel } from '../models/Food.js';

export const foodsRouter = Router();
foodsRouter.use(requireAuth);

const OFF_USER_AGENT = 'fitness-tracker (personal use, https://fitness.robinkarlsson.fi)';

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
    foods = await FoodModel.find({ name: { $regex: q, $options: 'i' } })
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
