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
const OFF_SEARCH_TIMEOUT_MS = 5000;

interface OffSearchHit {
  code?: string;
  product_name?: string;
  brands?: string[] | string;
  nutriments?: Record<string, number>;
  image_front_small_url?: string;
  image_small_url?: string;
  quantity?: string;
}

// Fineli only has generic foods (raw tofu, generic bread, ...) — Finnish
// retail brands like "Jalotofu" or "Härkis" aren't in it at all, so local
// search can never find them no matter how it's tuned. Queried alongside
// local search on every request (see the caller) and caches hits the same
// way /barcode/:code does, so they're searchable locally from then on too.
async function searchOpenFoodFacts(q: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OFF_SEARCH_TIMEOUT_MS);
  try {
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=10&fields=product_name,brands,code,nutriments,image_front_small_url,image_small_url,quantity`;
    const offRes = await fetch(url, { headers: { 'User-Agent': OFF_USER_AGENT }, signal: controller.signal });
    if (!offRes.ok) return [];
    const data = (await offRes.json()) as { hits?: OffSearchHit[] };
    const hits = (data.hits ?? []).filter(
      (h) => h.code && h.product_name && h.nutriments?.['energy-kcal_100g'] !== undefined
    );

    return await Promise.all(
      hits.map((h) => {
        const n = h.nutriments!;
        const brand = Array.isArray(h.brands) ? h.brands[0] : h.brands?.split(',')[0]?.trim();
        const imageUrl = h.image_front_small_url || h.image_small_url;
        return FoodModel.findOneAndUpdate(
          { barcode: h.code },
          {
            source: 'openfoodfacts',
            sourceId: h.code,
            barcode: h.code,
            ...(brand ? { brand } : {}),
            ...(imageUrl ? { imageUrl } : {}),
            ...(h.quantity ? { packageSize: h.quantity } : {}),
            name: h.product_name!.trim(),
            kcal: n['energy-kcal_100g'] ?? 0,
            proteinG: n['proteins_100g'] ?? 0,
            carbsG: n['carbohydrates_100g'] ?? 0,
            fatG: n['fat_100g'] ?? 0,
          },
          { upsert: true, new: true }
        );
      })
    );
  } catch (err) {
    console.error('Open Food Facts search failed', err);
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

foodsRouter.get('/favorites', async (_req, res) => {
  const foods = await FoodModel.find({ isFavorite: true }).sort({ name: 1 });
  res.json({ foods });
});

// Validates the optional "log by piece" fields shared by POST / and
// PATCH /:id — both must be present together (a unit weight without a label
// is just as unusable as a label without a weight), or both absent.
function parseUnitFields(
  body: Record<string, unknown>
): { ok: true; value: { unitWeightG?: number; unitLabel?: string } } | { ok: false; error: string } {
  const { unitWeightG, unitLabel } = body;
  if (unitWeightG === undefined && unitLabel === undefined) return { ok: true, value: {} };
  if (typeof unitWeightG !== 'number' || unitWeightG <= 0) {
    return { ok: false, error: 'unitWeightG must be a positive number' };
  }
  if (typeof unitLabel !== 'string' || !unitLabel.trim()) {
    return { ok: false, error: 'unitLabel is required when unitWeightG is set' };
  }
  return { ok: true, value: { unitWeightG, unitLabel: unitLabel.trim() } };
}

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
  const unitFields = parseUnitFields(req.body ?? {});
  if (!unitFields.ok) return res.status(400).json({ error: unitFields.error });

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
    ...unitFields.value,
  });
  res.status(201).json({ food });
});

foodsRouter.patch('/:id', async (req, res) => {
  const { isFavorite } = req.body ?? {};
  const unitFields = parseUnitFields(req.body ?? {});
  if (!unitFields.ok) return res.status(400).json({ error: unitFields.error });
  if (isFavorite !== undefined && typeof isFavorite !== 'boolean') {
    return res.status(400).json({ error: 'isFavorite must be a boolean' });
  }
  if (isFavorite === undefined && Object.keys(unitFields.value).length === 0) {
    return res.status(400).json({ error: 'isFavorite or unitWeightG/unitLabel is required' });
  }
  const food = await FoodModel.findByIdAndUpdate(
    req.params.id,
    { ...(isFavorite !== undefined ? { isFavorite } : {}), ...unitFields.value },
    { new: true }
  );
  if (!food) return res.status(404).json({ error: 'Food not found' });
  res.json({ food });
});

// Searches the locally-imported Fineli dataset plus any Open Food Facts
// products looked up by barcode before (see /barcode/:code below), merged
// with a live Open Food Facts name search. $text handles multi-word queries
// regardless of word order, ranked by relevance; falls back to the old
// substring match for partial-word type-ahead, since $text only matches
// whole tokens.
//
// OFF is queried unconditionally, not just when local search is empty —
// Fineli's ~3700 generic foods are dense enough that almost any food-ish
// word (e.g. "tofu") already matches *something* locally, so an
// empty-results-only fallback would never fire for a query like "jalotofu"
// if it happened to also loosely match an unrelated generic entry. Running
// both in parallel (kicked off before awaiting the local queries so the
// OFF round-trip overlaps with Mongo's, rather than stacking afterward)
// means a specific branded product is never hidden just because *some*
// weaker local match already existed.
foodsRouter.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) return res.json({ foods: [] });

  const offPromise = searchOpenFoodFacts(q);

  let local = await FoodModel.find(
    { $text: { $search: q } },
    { score: { $meta: 'textScore' } }
  )
    .sort({ score: { $meta: 'textScore' } })
    .limit(20);

  if (local.length === 0) {
    local = await FoodModel.find({ name: { $regex: escapeRegex(q), $options: 'i' } })
      .limit(20)
      .sort({ name: 1 });
  }

  const offResults = await offPromise;
  // Deduped by _id — a product cached from an earlier search shows up via
  // both paths and would otherwise be listed twice.
  const localIds = new Set(local.map((f) => f._id.toString()));
  const merged = [...local, ...offResults.filter((f) => !localIds.has(f._id.toString()))];

  // Ranked by how literally the query matches each name — not by which
  // source found it — so a loose local match (Mongo's $text stems and
  // scores by word relevance, which can surface a dish that merely
  // mentions the query ingredient) doesn't bury a precise OFF product name
  // match further down the list just because it happened to come from the
  // second source. A plain startsWith isn't enough either: Fineli names
  // compound dishes like "TOFU-PERUNAVUOKA" and "TOFUPIHVI" that also
  // technically start with "tofu" — so word-boundary-aware matching is what
  // actually separates a standalone "Tofu" product from those. Stable sort
  // keeps each source's own relevance order as the tiebreaker within the
  // same rank.
  const lowerQ = q.toLowerCase();
  const isWordChar = (c: string) => /[a-zà-öø-ÿ0-9]/i.test(c);
  function matchRank(name: string): number {
    const n = name.toLowerCase();
    if (n === lowerQ) return 3; // exact match
    const idx = n.indexOf(lowerQ);
    if (idx === -1) return 0; // stemmed $text match with no literal substring at all
    const left = idx === 0 || !isWordChar(n[idx - 1]);
    const right = !isWordChar(n[idx + lowerQ.length] ?? '');
    return left && right ? 2 : 1; // query stands alone as a word vs. fused into a larger one
  }
  merged.sort((a, b) => matchRank(b.name) - matchRank(a.name));

  const foods = merged.slice(0, 20);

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
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,nutriments,brands,image_front_small_url,image_small_url,quantity`,
    { headers: { 'User-Agent': OFF_USER_AGENT } }
  );
  const offData = (await offRes.json()) as {
    status?: number;
    product?: {
      product_name?: string;
      nutriments?: Record<string, number>;
      brands?: string;
      image_front_small_url?: string;
      image_small_url?: string;
      quantity?: string;
    };
  };

  if (!offData.product || offData.status === 0) {
    return res.status(404).json({ error: 'Tuotetta ei löytynyt' });
  }

  const n = offData.product.nutriments ?? {};
  // OFF's "brands" field is often a comma-separated list (parent company
  // plus sub-brands) — the first entry is the one shoppers actually
  // recognize on the package, e.g. "Valio,Some Other Co".
  const brand = offData.product.brands?.split(',')[0]?.trim() || undefined;
  const imageUrl = offData.product.image_front_small_url || offData.product.image_small_url;
  const food = await FoodModel.findOneAndUpdate(
    { barcode: code },
    {
      source: 'openfoodfacts',
      sourceId: code,
      barcode: code,
      ...(brand ? { brand } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(offData.product.quantity ? { packageSize: offData.product.quantity } : {}),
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
