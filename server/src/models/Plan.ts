import { Schema, model, Types, type InferSchemaType } from 'mongoose';

// An imported workout plan (docs/workout-plans-spec.md). One `active` plan
// per user; replaced ones are kept as `archived` history.
const targetFields = {
  sets: { type: Number, required: true, min: 1 },
  repsMin: { type: Number, min: 1 },
  repsMax: { type: Number, min: 1 },
  weightKg: { type: Number, min: 0 },
  minutes: { type: Number, min: 1 },
};

const planExerciseSchema = new Schema(
  {
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
    // The name as written in the plan text (export keeps the user's wording).
    name: { type: String, required: true },
    core: { type: Boolean, default: true },
    ...targetFields,
    note: { type: String },
  },
  { _id: false }
);

const planWorkoutSchema = new Schema(
  {
    // Stable id for rotation tracking — survives a rename of the workout.
    key: { type: String, required: true },
    name: { type: String, required: true },
    note: { type: String },
    exercises: { type: [planExerciseSchema], default: [] },
  },
  { _id: false }
);

const planSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    notes: { type: [{ key: String, value: String, _id: false }], default: [] },
    durationWeeks: { type: Number },
    pace: { type: { min: Number, max: Number, _id: false } },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
    sourceText: { type: String, required: true },
    startedAt: { type: Date, default: () => new Date() },
    endedAt: { type: Date },
    workouts: { type: [planWorkoutSchema], default: [] },
  },
  { timestamps: true }
);

planSchema.index({ userId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });

export type Plan = InferSchemaType<typeof planSchema> & { _id: Types.ObjectId };

export const PlanModel = model('Plan', planSchema);
