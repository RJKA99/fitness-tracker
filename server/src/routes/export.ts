import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { UserModel } from '../models/User.js';
import { WorkoutModel } from '../models/Workout.js';
import { FoodEntryModel } from '../models/FoodEntry.js';
import { WeightEntryModel } from '../models/WeightEntry.js';
import { StepEntryModel } from '../models/StepEntry.js';
import { MealTemplateModel } from '../models/MealTemplate.js';
import { WorkoutTemplateModel } from '../models/WorkoutTemplate.js';
import { ExerciseModel } from '../models/Exercise.js';
import { PlanModel } from '../models/Plan.js';
import { ExerciseAliasModel } from '../models/ExerciseAlias.js';

export const exportRouter = Router();
exportRouter.use(requireAuth);

// A full dump of everything this account has logged, as plain JSON — the
// only backup/portability path the app has, since there's no account
// recovery flow either. Excludes anything secret (password hash, API key
// hashes) and only exports the two fields of a profile.Profile that are
// actually personal.
exportRouter.get('/', async (req, res) => {
  const [user, workouts, foodEntries, weightEntries, stepEntries, mealTemplates, workoutTemplates, exercises, plans, exerciseAliases] =
    await Promise.all([
      UserModel.findById(req.userId).select('email heightCm birthDate sex activityLevel createdAt'),
      WorkoutModel.find({ userId: req.userId }).sort({ date: 1 }),
      FoodEntryModel.find({ userId: req.userId }).sort({ date: 1 }),
      WeightEntryModel.find({ userId: req.userId }).sort({ date: 1 }),
      StepEntryModel.find({ userId: req.userId }).sort({ date: 1 }),
      MealTemplateModel.find({ userId: req.userId }).sort({ name: 1 }),
      WorkoutTemplateModel.find({ userId: req.userId }).sort({ name: 1 }),
      // Not user-owned (shared catalog), included so exerciseId references
      // in `workouts` are human-readable without a second lookup.
      ExerciseModel.find().sort({ name: 1 }),
      PlanModel.find({ userId: req.userId }).sort({ startedAt: 1 }),
      ExerciseAliasModel.find({ userId: req.userId }),
    ]);

  res.json({
    exportedAt: new Date().toISOString(),
    profile: user,
    workouts,
    foodEntries,
    weightEntries,
    stepEntries,
    mealTemplates,
    workoutTemplates,
    exercises,
    plans,
    exerciseAliases,
  });
});
