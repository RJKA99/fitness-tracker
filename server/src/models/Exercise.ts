import { Schema, model, Types, type InferSchemaType } from 'mongoose';

export const EXERCISE_CATEGORIES = ['push', 'pull', 'legs', 'core', 'cardio', 'bodyweight', 'other'] as const;
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number];

const exerciseSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: EXERCISE_CATEGORIES, default: 'other' },
    isCustom: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export type Exercise = InferSchemaType<typeof exerciseSchema> & { _id: Types.ObjectId };

export const ExerciseModel = model('Exercise', exerciseSchema);
