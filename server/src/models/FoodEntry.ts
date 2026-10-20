import { Schema, model, Types, type InferSchemaType } from 'mongoose';
import { FOOD_SOURCES } from './Food.js';

// Nutrient values are snapshotted per 100g at the time of logging, so
// historical entries stay stable even if Fineli's data changes later.
const foodEntrySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, required: true, index: true },
    source: { type: String, enum: FOOD_SOURCES, default: 'fineli' },
    sourceId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    quantityGrams: { type: Number, required: true, min: 0 },
    mealTemplateId: { type: Schema.Types.ObjectId, ref: 'MealTemplate' },
    mealName: { type: String, trim: true },
    per100g: {
      kcal: { type: Number, required: true },
      proteinG: { type: Number, required: true },
      carbsG: { type: Number, required: true },
      fatG: { type: Number, required: true },
    },
  },
  { timestamps: true }
);

export type FoodEntry = InferSchemaType<typeof foodEntrySchema> & { _id: Types.ObjectId };

export const FoodEntryModel = model('FoodEntry', foodEntrySchema);
