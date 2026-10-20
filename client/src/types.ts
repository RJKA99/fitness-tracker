export interface AuthUser {
  id: string;
  email: string;
}

export interface Exercise {
  _id: string;
  name: string;
  category: string;
  isCustom: boolean;
}

export interface WorkoutSet {
  weightKg: number;
  reps: number;
}

export interface WorkoutEntry {
  exerciseId: string;
  sets: WorkoutSet[];
}

export type WorkoutStatus = 'planned' | 'done';

export interface Workout {
  _id: string;
  date: string;
  entries: WorkoutEntry[];
  status: WorkoutStatus;
}

export interface Food {
  _id: string;
  fineliId: string;
  name: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface FoodEntry {
  _id: string;
  date: string;
  fineliId: string;
  name: string;
  quantityGrams: number;
  per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number };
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
