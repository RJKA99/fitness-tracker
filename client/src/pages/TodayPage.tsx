import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Layout } from '../components/Layout';
import { todayIso } from '../utils/dates';
import type { FoodEntry, StepEntry, WeightEntry, Workout } from '../types';

export function TodayPage() {
  const { logout } = useAuth();
  const [foodEntries, setFoodEntries] = useState<FoodEntry[]>([]);
  const [weight, setWeight] = useState<WeightEntry | null>(null);
  const [steps, setSteps] = useState<StepEntry | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);

  useEffect(() => {
    const today = todayIso();
    apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`).then((res) =>
      setFoodEntries(res.foodEntries)
    );
    apiFetch<{ weightEntries: WeightEntry[] }>(`/weight-entries?from=${today}&to=${today}`).then((res) =>
      setWeight(res.weightEntries[0] ?? null)
    );
    apiFetch<{ stepEntries: StepEntry[] }>(`/step-entries?from=${today}&to=${today}`).then((res) =>
      setSteps(res.stepEntries[0] ?? null)
    );
    apiFetch<{ workouts: Workout[] }>(`/workouts?from=${today}&to=${today}`).then((res) => setWorkouts(res.workouts));
  }, []);

  const totalKcal = foodEntries.reduce((sum, e) => sum + (e.per100g.kcal * e.quantityGrams) / 100, 0);
  const totalProtein = foodEntries.reduce((sum, e) => sum + (e.per100g.proteinG * e.quantityGrams) / 100, 0);
  const totalCarbs = foodEntries.reduce((sum, e) => sum + (e.per100g.carbsG * e.quantityGrams) / 100, 0);
  const totalFat = foodEntries.reduce((sum, e) => sum + (e.per100g.fatG * e.quantityGrams) / 100, 0);

  return (
    <Layout>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-slate-900">Tänään</h1>
        <button onClick={() => logout()} className="text-sm text-slate-400">
          Kirjaudu ulos
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 p-4">
        <div className="text-3xl font-bold text-slate-900">{Math.round(totalKcal)} kcal</div>
        <div className="mt-1 text-sm text-slate-500">
          P {Math.round(totalProtein)}g · H {Math.round(totalCarbs)}g · R {Math.round(totalFat)}g
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Paino</div>
          <div className="text-lg font-semibold">{weight ? `${weight.weightKg} kg` : '—'}</div>
        </div>
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">Askeleet</div>
          <div className="text-lg font-semibold">{steps ? steps.steps.toLocaleString('fi-FI') : '—'}</div>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 p-4">
        <div className="text-xs text-slate-500">Treeni tänään</div>
        <div className="text-lg font-semibold">
          {workouts.length > 0 ? `${workouts.length} treeni(ä) kirjattu` : 'Ei treeniä'}
        </div>
      </div>
    </Layout>
  );
}
