import { Schema, model, Types, type InferSchemaType } from 'mongoose';
import { FOOD_SOURCES } from './Food.js';

// A reusable named "annos" — one or more foods with fixed quantities, so a
// recurring combination (e.g. "Aamupala") can be logged in one step instead
// of re-searching each ingredient. Items snapshot per100g like FoodEntry
// does, so editing a template later doesn't retroactively change nutrition
// math for entries already logged from it.
const mealTemplateSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    items: {
      type: [
        {
          source: { type: String, enum: FOOD_SOURCES, default: 'fineli' },
          sourceId: { type: String, required: true },
          name: { type: String, required: true, trim: true },
          quantityGrams: { type: Number, required: true, min: 0 },
          per100g: {
            kcal: { type: Number, required: true },
            proteinG: { type: Number, required: true },
            carbsG: { type: Number, required: true },
            fatG: { type: Number, required: true },
          },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

export type MealTemplate = InferSchemaType<typeof mealTemplateSchema> & { _id: Types.ObjectId };

export const MealTemplateModel = model('MealTemplate', mealTemplateSchema);
