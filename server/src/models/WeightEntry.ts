import { Schema, model, Types, type InferSchemaType } from 'mongoose';

const weightEntrySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, required: true },
    weightKg: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

weightEntrySchema.index({ userId: 1, date: 1 }, { unique: true });

export type WeightEntry = InferSchemaType<typeof weightEntrySchema> & { _id: Types.ObjectId };

export const WeightEntryModel = model('WeightEntry', weightEntrySchema);
