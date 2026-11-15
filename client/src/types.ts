export interface AuthUser {
  id: string;
  email: string;
  role?: 'user' | 'admin';
}

export interface AdminUser {
  _id: string;
  email: string;
  role: 'user' | 'admin';
  aiCallsUsed: number;
  aiCallsLimit: number;
  createdAt: string;
}

export type Sex = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export interface Profile {
  heightCm: number | null;
  birthDate: string | null;
  sex: Sex | null;
  activityLevel: ActivityLevel | null;
}

export interface RegisterProfileFields {
  heightCm: number;
  weightKg: number;
  birthDate: string;
  sex: Sex;
  activityLevel: ActivityLevel;
}

export interface ApiKeySummary {
  _id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface Exercise {
  _id: string;
  name: string;
  category: string;
  isCustom: boolean;
}

export interface WorkoutSet {
  weightKg?: number;
  reps?: number;
  minutes?: number;
  kcal?: number;
}

export interface PlanTarget {
  sets: number;
  repsMin?: number;
  repsMax?: number;
  weightKg?: number;
  minutes?: number;
}

export interface WorkoutEntry {
  exerciseId: string;
  sets: WorkoutSet[];
  // Present when the workout was started from a plan (docs/workout-plans-spec.md).
  target?: PlanTarget;
  optional?: boolean;
}

export type WorkoutStatus = 'planned' | 'done';

export interface Workout {
  _id: string;
  date: string;
  name?: string;
  entries: WorkoutEntry[];
  status: WorkoutStatus;
  planId?: string;
  planWorkoutKey?: string;
}

export interface ExerciseHistoryPoint {
  date: string;
  sets: WorkoutSet[];
}

export interface NewRecord {
  exerciseId: string;
  exerciseName: string;
  metric: 'weight' | 'reps';
  value: number;
}

export interface WorkoutTemplate {
  _id: string;
  name: string;
  exerciseIds: string[];
}

export type FoodSource = 'fineli' | 'openfoodfacts' | 'manual' | 'ai_estimate' | 'voice_estimate';

export interface Food {
  _id: string;
  source: FoodSource;
  sourceId: string;
  barcode?: string;
  brand?: string;
  imageUrl?: string;
  packageSize?: string;
  isFavorite?: boolean;
  unitWeightG?: number;
  unitLabel?: string;
  name: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface FoodEntry {
  _id: string;
  date: string;
  source: FoodSource;
  sourceId: string;
  name: string;
  quantityGrams: number;
  mealTemplateId?: string;
  mealName?: string;
  per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number };
}

export interface MealTemplateItem {
  source: FoodSource;
  sourceId: string;
  name: string;
  quantityGrams: number;
  per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number };
}

export interface MealTemplate {
  _id: string;
  name: string;
  items: MealTemplateItem[];
}

export interface WeightEntry {
  _id: string;
  date: string;
  weightKg: number;
}

export interface StepEntry {
  _id: string;
  date: string;
  steps: number;
  source: string;
}

export interface SupplementEntry {
  _id: string;
  date: string;
  name: string;
  amount: number;
  unit: string;
}

export type ProgressMetric = 'e1rm' | 'reps' | 'kcal' | 'minutes';
export type ProgressStatus = 'progressing' | 'plateau' | 'declining' | 'paused' | 'insufficient';

// One exercise's row in GET /workouts/progress — see server/src/utils/progress.ts.
export interface ExerciseProgress {
  exerciseId: string;
  name: string;
  category: string;
  metric: ProgressMetric;
  sessions: number;
  lastDate: string;
  daysSinceLast: number;
  current: number;
  best: number;
  rawRatePerMonth: number | null;
  ratePerMonth: number | null;
  sessionsSinceBest: number;
  status: ProgressStatus;
  confident: boolean;
}

export interface ProgressSummary {
  overallRatePerMonth: number | null;
  exercises: ExerciseProgress[];
}

export interface PlanExercise extends PlanTarget {
  exerciseId: string;
  name: string;
  core: boolean;
  note?: string;
}

export interface PlanWorkout {
  key: string;
  name: string;
  note?: string;
  exercises: PlanExercise[];
}

export interface Plan {
  _id: string;
  name: string;
  notes: { key: string; value: string }[];
  durationWeeks?: number;
  pace?: { min: number; max: number };
  status: 'active' | 'archived';
  startedAt: string;
  endedAt?: string;
  workouts: PlanWorkout[];
}

export interface PlanNextUp {
  key: string;
  name: string;
  lastDoneAt: string | null;
  daysSince: number | null;
}

// POST /plans/parse — the plan as parsed (names as written), not yet saved.
export interface ParsedPlan {
  name: string;
  durationWeeks?: number;
  pace?: { min: number; max: number };
  notes: { key: string; value: string }[];
  workouts: { name: string; note?: string; exercises: (PlanTarget & { name: string; core: boolean; note?: string })[] }[];
}

export interface ExerciseMatch {
  name: string;
  status: 'exact' | 'alias' | 'suggest' | 'new';
  exerciseId?: string;
  suggestions: { exerciseId: string; name: string }[];
  guessedCategory: string;
}

export interface PlanParseErrorItem {
  line: number;
  message: string;
}
