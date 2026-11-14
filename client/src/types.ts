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

export interface WorkoutEntry {
  exerciseId: string;
  sets: WorkoutSet[];
}

export type WorkoutStatus = 'planned' | 'done';

export interface Workout {
  _id: string;
  date: string;
  name?: string;
  entries: WorkoutEntry[];
  status: WorkoutStatus;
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
