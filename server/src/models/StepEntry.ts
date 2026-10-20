import { Schema, model, Types, type InferSchemaType } from 'mongoose';

const stepEntrySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, required: true },
    steps: { type: Number, required: true, min: 0 },
    source: { type: String, enum: ['manual', 'healthkit_shortcut'], default: 'manual' },
  },
  { timestamps: true }
);

stepEntrySchema.index({ userId: 1, date: 1 }, { unique: true });

export type StepEntry = InferSchemaType<typeof stepEntrySchema> & { _id: Types.ObjectId };

export const StepEntryModel = model('StepEntry', stepEntrySchema);
