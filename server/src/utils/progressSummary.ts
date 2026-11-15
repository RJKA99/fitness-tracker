import { WorkoutModel } from '../models/Workout.js';
import { ExerciseModel } from '../models/Exercise.js';
import { exerciseProgress, overallRate, type SessionInput } from './progress.js';

// Per-exercise progress trends plus the overall rate, for /kehitys and the
// plan-writing AI prompt — see utils/progress.ts for the method.
export async function computeProgressSummary(userId: string) {
  const workouts = await WorkoutModel.find({ userId, status: 'done' }).sort({ date: 1 });
  const byExercise = new Map<string, SessionInput[]>();
  for (const w of workouts) {
    for (const e of w.entries) {
      const id = e.exerciseId.toString();
      byExercise.set(id, [...(byExercise.get(id) ?? []), { date: w.date, sets: e.sets }]);
    }
  }
  const exercises = await ExerciseModel.find({ _id: { $in: [...byExercise.keys()] } });

  const items = exercises
    .map((ex) => {
      const p = exerciseProgress(ex.category, byExercise.get(ex._id.toString()) ?? []);
      return p && { exerciseId: ex._id.toString(), name: ex.name, category: ex.category, ...p };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => (b.ratePerMonth ?? -Infinity) - (a.ratePerMonth ?? -Infinity));

  return { overallRatePerMonth: overallRate(items), exercises: items };
}
