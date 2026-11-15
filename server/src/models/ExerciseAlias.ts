import { Schema, model } from 'mongoose';

// A plan-import name the user mapped to an existing exercise ("Hack-kyykky"
// → Hack squat), so the same AI wording matches automatically next time.
// Per user: the exercise catalog is shared, wording preferences aren't.
const exerciseAliasSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    alias: { type: String, required: true }, // normalizeExerciseName() form
    exerciseId: { type: Schema.Types.ObjectId, ref: 'Exercise', required: true },
  },
  { timestamps: true }
);

exerciseAliasSchema.index({ userId: 1, alias: 1 }, { unique: true });

export const ExerciseAliasModel = model('ExerciseAlias', exerciseAliasSchema);
