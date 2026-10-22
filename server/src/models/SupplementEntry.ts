import { Schema, model, Types, type InferSchemaType } from 'mongoose';

// A day can have several supplement entries (unlike weight/steps, which are
// one value per day) — same shape as FoodEntry: free-form name + amount,
// no reference dataset lookup required to log one.
const supplementEntrySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, required: true, index: true },
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true, trim: true }, // e.g. "mg", "IU", "kpl"
  },
  { timestamps: true }
);

export type SupplementEntry = InferSchemaType<typeof supplementEntrySchema> & { _id: Types.ObjectId };

export const SupplementEntryModel = model('SupplementEntry', supplementEntrySchema);
