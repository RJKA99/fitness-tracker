import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { formatDate, todayIso } from '../utils/dates';
import type { FoodEntry, StepEntry, WeightEntry, Workout } from '../types';

const DAYS = 14;

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

export function HistoryPage() {
  const [days, setDays] = useState<
    Record<string, { kcal: number; weightKg: number | null; steps: number | null; workoutCount: number }>
  >({});

  useEffect(() => {
    const to = todayIso();
    const from = new Date();
    from.setDate(from.getDate() - (DAYS - 1));
    const fromIso = from.toISOString().slice(0, 10);

    Promise.all([
      apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${fromIso}&to=${to}`),
      apiFetch<{ weightEntries: WeightEntry[] }>(`/weight-entries?from=${fromIso}&to=${to}`),
      apiFetch<{ stepEntries: StepEntry[] }>(`/step-entries?from=${fromIso}&to=${to}`),
      apiFetch<{ workouts: Workout[] }>(`/workouts?from=${fromIso}&to=${to}`),
    ]).then(([foodRes, weightRes, stepRes, workoutRes]) => {
      const map: Record<string, { kcal: number; weightKg: number | null; steps: number | null; workoutCount: number }> =
        {};
      const get = (key: string) => (map[key] ??= { kcal: 0, weightKg: null, steps: null, workoutCount: 0 });

      for (const e of foodRes.foodEntries) get(dayKey(e.date)).kcal += (e.per100g.kcal * e.quantityGrams) / 100;
      for (const w of weightRes.weightEntries) get(dayKey(w.date)).weightKg = w.weightKg;
      for (const s of stepRes.stepEntries) get(dayKey(s.date)).steps = s.steps;
      for (const w of workoutRes.workouts) get(dayKey(w.date)).workoutCount += 1;

      setDays(map);
    });
  }, []);

  const sortedDates = Object.keys(days).sort((a, b) => (a < b ? 1 : -1));

  return (
    <Layout>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Historia</h1>
      {sortedDates.length === 0 && <p className="text-sm text-slate-500">Ei kirjauksia viimeisen 14 päivän aikana.</p>}
      <div className="space-y-2">
        {sortedDates.map((date) => {
          const d = days[date];
          return (
            <div key={date} className="rounded-xl border border-slate-200 p-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-medium">{formatDate(date)}</span>
                <span className="text-sm text-slate-500">{Math.round(d.kcal)} kcal</span>
              </div>
              <div className="flex gap-3 text-xs text-slate-500">
                <span>{d.weightKg ? `${d.weightKg} kg` : '—'}</span>
                <span>{d.steps ? `${d.steps.toLocaleString('fi-FI')} askelta` : '—'}</span>
                <span>{d.workoutCount > 0 ? `${d.workoutCount} treeni` : 'ei treeniä'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </Layout>
  );
}
