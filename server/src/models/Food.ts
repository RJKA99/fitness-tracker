import { Schema, model, Types, type InferSchemaType } from 'mongoose';

// Imported once from THL's Fineli open food-composition dataset (CC-BY),
// see src/scripts/importFood.ts. Values are per 100g.
const foodSchema = new Schema({
  fineliId: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, index: true },
  kcal: { type: Number, required: true },
  proteinG: { type: Number, required: true },
  carbsG: { type: Number, required: true },
  fatG: { type: Number, required: true },
});

export type Food = InferSchemaType<typeof foodSchema> & { _id: Types.ObjectId };

export const FoodModel = model('Food', foodSchema);
