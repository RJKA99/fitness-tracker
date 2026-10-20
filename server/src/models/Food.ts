import { Schema, model, Types, type InferSchemaType } from 'mongoose';

export const FOOD_SOURCES = ['fineli', 'openfoodfacts'] as const;
export type FoodSource = (typeof FOOD_SOURCES)[number];

// Foods come from two sources: THL's Fineli dataset (imported once, see
// src/scripts/importFood.ts) for generic Finnish foods, and Open Food
// Facts (looked up live by barcode, see routes/foods.ts) for branded
// packaged products Fineli doesn't have. Values are per 100g.
const foodSchema = new Schema({
  source: { type: String, enum: FOOD_SOURCES, required: true },
  sourceId: { type: String, required: true }, // Fineli FOODID, or the EAN/barcode
  barcode: { type: String }, // only set for openfoodfacts entries
  name: { type: String, required: true, trim: true },
  kcal: { type: Number, required: true },
  proteinG: { type: Number, required: true },
  carbsG: { type: Number, required: true },
  fatG: { type: Number, required: true },
});

foodSchema.index({ source: 1, sourceId: 1 }, { unique: true });
foodSchema.index({ barcode: 1 }, { unique: true, sparse: true });
foodSchema.index({ name: 'text' });

export type Food = InferSchemaType<typeof foodSchema> & { _id: Types.ObjectId };

export const FoodModel = model('Food', foodSchema);
