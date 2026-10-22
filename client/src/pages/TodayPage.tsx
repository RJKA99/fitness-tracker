import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Layout } from '../components/Layout';
import { WeightCard } from '../components/WeightCard';
import { StepsCard } from '../components/StepsCard';
import { useRefetchOnForeground } from '../hooks/useRefetchOnForeground';
import { relativeDayLabel, startOfMonthIso, startOfWeekIso, todayIso } from '../utils/dates';
import type { ApiKeySummary, FoodEntry, StepEntry, WeightEntry, Workout } from '../types';

export function TodayPage() {
  const { logout } = useAuth();
  const [foodEntries, setFoodEntries] = useState<FoodEntry[]>([]);
  const [weight, setWeight] = useState<WeightEntry | null>(null);
  const [steps, setSteps] = useState<StepEntry | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [nextWorkout, setNextWorkout] = useState<Workout | null>(null);
  const [healthConnected, setHealthConnected] = useState(false);
  const [recentWorkouts, setRecentWorkouts] = useState<Workout[]>([]);

  const today = todayIso();
  const weekStart = startOfWeekIso();
  const monthStart = startOfMonthIso();

  function loadMeasurements() {
    // No `from` bound — if today's weight hasn't been logged yet, this
    // falls back to the most recent prior entry instead of showing nothing.
    apiFetch<{ weightEntries: WeightEntry[] }>(`/weight-entries?to=${today}`).then((res) =>
      setWeight(res.weightEntries[0] ?? null)
    );
    apiFetch<{ stepEntries: StepEntry[] }>(`/step-entries?from=${today}&to=${today}`).then((res) =>
      setSteps(res.stepEntries[0] ?? null)
    );
  }

  function loadAll() {
    apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`).then((res) =>
      setFoodEntries(res.foodEntries)
    );
    loadMeasurements();
    apiFetch<{ workouts: Workout[] }>(`/workouts?from=${today}&to=${today}`).then((res) => setWorkouts(res.workouts));
    apiFetch<{ workout: Workout | null }>('/workouts/next').then((res) => setNextWorkout(res.workout));
    // One wide fetch covers both the weekly and monthly "treenejä tehty"
    // counts below — weekStart can fall in the previous month (e.g. early
    // in the month, before that month's first Monday), so take whichever
    // of the two bounds is earlier.
    const statsFrom = weekStart < monthStart ? weekStart : monthStart;
    apiFetch<{ workouts: Workout[] }>(`/workouts?from=${statsFrom}&to=${today}`).then((res) =>
      setRecentWorkouts(res.workouts)
    );
    // An API key existing means the Apple Health Shortcuts sync has been set
    // up (see /profiili) — in that case steps shouldn't default to manual entry.
    apiFetch<{ apiKeys: ApiKeySummary[] }>('/api-keys').then((res) => setHealthConnected(res.apiKeys.length > 0));
  }

  useEffect(loadAll, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "Add to Home Screen" keeps this page's WebView suspended instead of
  // unmounting it, so this re-fetch on foreground is what catches changes
  // made elsewhere (e.g. food logged) while this tab was backgrounded.
  useRefetchOnForeground(loadAll);

  const totalKcal = foodEntries.reduce((sum, e) => sum + (e.per100g.kcal * e.quantityGrams) / 100, 0);
  const totalProtein = foodEntries.reduce((sum, e) => sum + (e.per100g.proteinG * e.quantityGrams) / 100, 0);
  const totalCarbs = foodEntries.reduce((sum, e) => sum + (e.per100g.carbsG * e.quantityGrams) / 100, 0);
  const totalFat = foodEntries.reduce((sum, e) => sum + (e.per100g.fatG * e.quantityGrams) / 100, 0);

  const doneWorkouts = workouts.filter((w) => w.status !== 'planned');
  const plannedTodayWorkout = workouts.find((w) => w.status === 'planned') ?? null;
  const nextWorkoutIsToday = nextWorkout?.date.slice(0, 10) === today;

  const doneRecent = recentWorkouts.filter((w) => w.status === 'done');
  const weekWorkoutCount = doneRecent.filter((w) => w.date.slice(0, 10) >= weekStart).length;
  const monthWorkoutCount = doneRecent.filter((w) => w.date.slice(0, 10) >= monthStart).length;

  return (
    <Layout>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold text-white">Tänään</h1>
        <div className="flex items-center gap-3 text-sm">
          <Link to="/profiili" className="text-slate-500 transition hover:text-slate-300">
            Profiili
          </Link>
          <button onClick={() => logout()} className="text-slate-500 transition hover:text-slate-300">
            Kirjaudu ulos
          </button>
        </div>
      </div>

      <div className="mb-4 flex gap-3">
        <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">📈 Tällä viikolla</div>
          <div className="text-lg font-semibold text-white">{weekWorkoutCount} treeni{weekWorkoutCount === 1 ? '' : 'ä'}</div>
        </div>
        <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">📈 Tässä kuussa</div>
          <div className="text-lg font-semibold text-white">{monthWorkoutCount} treeni{monthWorkoutCount === 1 ? '' : 'ä'}</div>
        </div>
      </div>

      <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-5">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold text-white">{Math.round(totalKcal)}</span>
          <span className="text-sm text-slate-400">kcal 🔥</span>
        </div>
        <div className="mt-1 text-sm text-slate-400">
          P {Math.round(totalProtein)}g · H {Math.round(totalCarbs)}g · R {Math.round(totalFat)}g
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <WeightCard
          weightKg={weight?.weightKg ?? null}
          date={weight?.date.slice(0, 10) ?? null}
          onSave={async (value) => {
            await apiFetch('/weight-entries', {
              method: 'PUT',
              body: JSON.stringify({ date: today, weightKg: value }),
            });
            loadMeasurements();
          }}
        />
        <StepsCard
          steps={steps?.steps ?? null}
          healthConnected={healthConnected}
          onSave={async (value) => {
            await apiFetch('/step-entries', {
              method: 'PUT',
              body: JSON.stringify({ date: today, steps: value }),
            });
            loadMeasurements();
          }}
        />
      </div>

      {plannedTodayWorkout && doneWorkouts.length === 0 ? (
        <Link
          to={`/treeni/${plannedTodayWorkout._id}`}
          className="mt-3 block rounded-2xl border border-emerald-500/40 bg-white/5 p-4 transition hover:border-emerald-500/70"
        >
          <div className="text-xs text-slate-400">🏋️ Treeni tänään</div>
          <div className="text-lg font-semibold text-white">
            {plannedTodayWorkout.name || 'Treeni'} suunniteltu — ei vielä kirjattu
          </div>
        </Link>
      ) : (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">🏋️ Treeni tänään</div>
          <div className="text-lg font-semibold text-white">
            {doneWorkouts.length > 0 ? `${doneWorkouts.length} treeni(ä) kirjattu` : 'Ei treeniä'}
          </div>
        </div>
      )}

      {nextWorkout && !nextWorkoutIsToday ? (
        <Link
          to={`/treeni/${nextWorkout._id}`}
          className="mt-3 block rounded-2xl border border-emerald-500/40 bg-white/5 p-4 transition hover:border-emerald-500/70"
        >
          <div className="text-xs text-slate-400">📅 Seuraava treeni</div>
          <div className="text-lg font-semibold text-white">
            {nextWorkout.name || 'Treeni'} — {relativeDayLabel(nextWorkout.date)}
          </div>
        </Link>
      ) : !nextWorkout ? (
        <Link
          to="/treeni"
          className="mt-3 block rounded-2xl border border-white/10 bg-white/5 p-4 transition hover:border-white/20"
        >
          <div className="text-xs text-slate-400">📅 Seuraava treeni</div>
          <div className="text-sm text-slate-300">Ei suunniteltuja treenejä — suunnittele uusi</div>
        </Link>
      ) : null}
    </Layout>
  );
}
