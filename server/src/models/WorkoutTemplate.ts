import { Schema, model, Types, type InferSchemaType } from 'mongoose';

// A reusable named list of exercises (no sets/weights) — "quick pick" a
// recurring workout like "Rintatreeni" instead of rebuilding it each time.
const workoutTemplateSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    exerciseIds: { type: [Schema.Types.ObjectId], ref: 'Exercise', default: [] },
  },
  { timestamps: true }
);

export type WorkoutTemplate = InferSchemaType<typeof workoutTemplateSchema> & { _id: Types.ObjectId };

export const WorkoutTemplateModel = model('WorkoutTemplate', workoutTemplateSchema);
