import { Schema, model, Types, type InferSchemaType } from 'mongoose';

export const FOOD_SOURCES = ['fineli', 'openfoodfacts', 'manual', 'ai_estimate', 'voice_estimate'] as const;
export type FoodSource = (typeof FOOD_SOURCES)[number];

// Foods come from five sources: THL's Fineli dataset (imported once, see
// src/scripts/importFood.ts) for generic Finnish foods, Open Food Facts
// (looked up live by barcode, see routes/foods.ts) for branded packaged
// products Fineli doesn't have, foods Robin types in by hand for anything
// neither of those has, AI estimates from a plate photo, and AI estimates
// parsed from a spoken description (both in routes/ai.ts) for things with
// no lookup at all, like a buffet lunch or a quick ad-hoc snack. Values are
// per 100g.
const foodSchema = new Schema({
  source: { type: String, enum: FOOD_SOURCES, required: true },
  sourceId: { type: String, required: true }, // Fineli FOODID, EAN/barcode, or own _id for manual entries
  barcode: { type: String }, // only set for openfoodfacts entries
  brand: { type: String, trim: true }, // e.g. "Valio" — only set for openfoodfacts entries that have one
  imageUrl: { type: String }, // product thumbnail, only set for openfoodfacts entries that have one
  packageSize: { type: String, trim: true }, // e.g. "300g" — only set for openfoodfacts entries that have one
  name: { type: String, required: true, trim: true },
  kcal: { type: Number, required: true },
  proteinG: { type: Number, required: true },
  carbsG: { type: Number, required: true },
  fatG: { type: Number, required: true },
  isFavorite: { type: Boolean, default: false },
  // Lets a food be logged by piece count instead of grams (e.g. "2
  // kananmunaa") — unitWeightG is the average weight of one unit, used to
  // convert kpl -> grams client-side; quantityGrams on the FoodEntry stays
  // the source of truth either way. Any food can have these set, regardless
  // of source — editable from the food-review card, not just at creation.
  unitWeightG: { type: Number, min: 0 },
  unitLabel: { type: String, trim: true }, // e.g. "kananmuna" — falls back to a generic "kpl" in the UI
});

foodSchema.index({ source: 1, sourceId: 1 }, { unique: true });
foodSchema.index({ barcode: 1 }, { unique: true, sparse: true });
foodSchema.index({ name: 'text' });

export type Food = InferSchemaType<typeof foodSchema> & { _id: Types.ObjectId };

export const FoodModel = model('Food', foodSchema);
