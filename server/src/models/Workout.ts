import { Schema, model, Types, type InferSchemaType } from 'mongoose';

// A "set" is either a strength set (weightKg/reps) or a cardio segment
// (minutes/kcal) — which fields apply depends on the exercise's category,
// not something this schema tracks itself, so all four stay optional.
const setSchema = new Schema(
  {
    weightKg: { type: Number, min: 0 },
    reps: { type: Number, min: 0 },
    minutes: { type: Number, min: 0 },
    kcal: { type: Number, min: 0 },
  },
  { _id: false }
);

// A plan workout's target for one exercise, snapshotted when the workout is
// started from the plan. Kept beside `sets` (what was actually done), never
// in them, so an untouched target can't be saved as if it was performed.
const targetSchema = new Schema(
  {
    sets: { type: Number, min: 1 },
    repsMin: { type: Number, min: 1 },
    repsMax: { type: Number, min: 1 },
    weightKg: { type: Number, min: 0 },
    minutes: { type: Number, min: 1 },
  },
  { _id: false }
);

const entrySchema = new Schema(
  {
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
    sets: { type: [setSchema], default: [] },
    target: { type: targetSchema },
    // Optional ("- ") plan exercise — skippable on a short day.
    optional: { type: Boolean },
  },
  { _id: false }
);

export const WORKOUT_STATUSES = ['planned', 'done'] as const;
export type WorkoutStatus = (typeof WORKOUT_STATUSES)[number];

const workoutSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: Date, required: true, index: true },
    name: { type: String, trim: true },
    entries: { type: [entrySchema], default: [] },
    status: { type: String, enum: WORKOUT_STATUSES, default: 'done' },
    // Set when started from a plan (routes/plans.ts) — drives the rotation.
    planId: { type: Schema.Types.ObjectId, ref: 'Plan' },
    planWorkoutKey: { type: String },
  },
  { timestamps: true }
);

workoutSchema.index({ userId: 1, date: -1 });

export type Workout = InferSchemaType<typeof workoutSchema> & { _id: Types.ObjectId };

export const WorkoutModel = model('Workout', workoutSchema);
