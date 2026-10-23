import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Layout } from '../components/Layout';
import { WeightCard } from '../components/WeightCard';
import { StepsCard } from '../components/StepsCard';
import { SupplementsCard } from '../components/SupplementsCard';
import { useRefetchOnForeground } from '../hooks/useRefetchOnForeground';
import {
  computeDayStreak,
  computeWeekStreak,
  mondayOfIso,
  relativeDayLabel,
  startOfMonthIso,
  startOfWeekIso,
  todayIso,
} from '../utils/dates';
import type { ApiKeySummary, FoodEntry, NewRecord, StepEntry, SupplementEntry, WeightEntry, Workout } from '../types';

// How far back to look when computing streaks — long enough to capture a
// realistic multi-month streak without pulling someone's entire history.
const STREAK_WINDOW_DAYS = 370;

export function TodayPage() {
  const { logout } = useAuth();
  const location = useLocation();
  const [foodEntries, setFoodEntries] = useState<FoodEntry[]>([]);
  const [weight, setWeight] = useState<WeightEntry | null>(null);
  const [steps, setSteps] = useState<StepEntry | null>(null);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [nextWorkout, setNextWorkout] = useState<Workout | null>(null);
  const [healthConnected, setHealthConnected] = useState(false);
  const [recentWorkouts, setRecentWorkouts] = useState<Workout[]>([]);
  const [supplementEntries, setSupplementEntries] = useState<SupplementEntry[]>([]);
  const [weightStreakDays, setWeightStreakDays] = useState(0);
  const [workoutStreakWeeks, setWorkoutStreakWeeks] = useState(0);
  const [supplementStreakDays, setSupplementStreakDays] = useState(0);
  const [newRecords, setNewRecords] = useState<NewRecord[]>(
    () => (location.state as { newRecords?: NewRecord[] } | null)?.newRecords ?? []
  );

  const today = todayIso();
  const weekStart = startOfWeekIso();
  const monthStart = startOfMonthIso();

  function loadMeasurements() {
    // No `from` bound — if today's weight hasn't been logged yet, this
    // falls back to the most recent prior entry instead of showing nothing.
    // The same response also powers the weight-logging streak below, so one
    // fetch does double duty instead of a second round trip.
    const streakFrom = new Date();
    streakFrom.setDate(streakFrom.getDate() - STREAK_WINDOW_DAYS);
    apiFetch<{ weightEntries: WeightEntry[] }>(
      `/weight-entries?from=${streakFrom.toISOString().slice(0, 10)}&to=${today}`
    ).then((res) => {
      setWeight(res.weightEntries[0] ?? null);
      const dates = new Set(res.weightEntries.map((e) => e.date.slice(0, 10)));
      setWeightStreakDays(computeDayStreak(dates, today));
    });
    apiFetch<{ stepEntries: StepEntry[] }>(`/step-entries?from=${today}&to=${today}`).then((res) =>
      setSteps(res.stepEntries[0] ?? null)
    );
  }

  function loadSupplements() {
    apiFetch<{ supplementEntries: SupplementEntry[] }>(`/supplement-entries?from=${today}&to=${today}`).then((res) =>
      setSupplementEntries(res.supplementEntries)
    );
    // Separate wider fetch for the streak — the card itself only needs
    // today's entries, so this stays independent of loadSupplements' main
    // response instead of widening every call to this endpoint.
    const streakFrom = new Date();
    streakFrom.setDate(streakFrom.getDate() - STREAK_WINDOW_DAYS);
    apiFetch<{ supplementEntries: SupplementEntry[] }>(
      `/supplement-entries?from=${streakFrom.toISOString().slice(0, 10)}&to=${today}`
    ).then((res) => {
      const dates = new Set(res.supplementEntries.map((e) => e.date.slice(0, 10)));
      setSupplementStreakDays(computeDayStreak(dates, today));
    });
  }

  function loadAll() {
    apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`).then((res) =>
      setFoodEntries(res.foodEntries)
    );
    loadMeasurements();
    loadSupplements();
    apiFetch<{ workouts: Workout[] }>(`/workouts?from=${today}&to=${today}`).then((res) => setWorkouts(res.workouts));
    apiFetch<{ workout: Workout | null }>('/workouts/next').then((res) => setNextWorkout(res.workout));
    // One wide fetch covers the weekly/monthly "treenejä tehty" counts below
    // plus the weekly streak — weekStart can fall in the previous month
    // (e.g. early in the month, before that month's first Monday) and the
    // streak window is wider still, so take the earliest of the three.
    const streakFrom = new Date();
    streakFrom.setDate(streakFrom.getDate() - STREAK_WINDOW_DAYS);
    const streakFromIso = streakFrom.toISOString().slice(0, 10);
    const statsFrom = [weekStart, monthStart, streakFromIso].sort()[0];
    apiFetch<{ workouts: Workout[] }>(`/workouts?from=${statsFrom}&to=${today}`).then((res) => {
      setRecentWorkouts(res.workouts);
      const doneWeekStarts = new Set(
        res.workouts.filter((w) => w.status === 'done').map((w) => mondayOfIso(w.date.slice(0, 10)))
      );
      setWorkoutStreakWeeks(computeWeekStreak(doneWeekStarts, today));
    });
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

      {newRecords.length > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-300">🎉 Uusi ennätys!</span>
            <button onClick={() => setNewRecords([])} className="text-xs text-amber-300/70 hover:text-amber-300">
              Sulje
            </button>
          </div>
          <div className="space-y-0.5">
            {newRecords.map((r) => (
              <div key={r.exerciseId} className="text-sm text-slate-200">
                {r.exerciseName}: {r.value}
                {r.metric === 'weight' ? ' kg' : ' toistoa'}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex gap-3">
        <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">📈 Tällä viikolla</div>
          <div className="text-lg font-semibold text-white">{weekWorkoutCount} treeni{weekWorkoutCount === 1 ? '' : 'ä'}</div>
        </div>
        <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">📈 Tässä kuussa</div>
          <div className="text-lg font-semibold text-white">{monthWorkoutCount} treeni{monthWorkoutCount === 1 ? '' : 'ä'}</div>
        </div>
      </div>

      <div className="mb-4 flex gap-3">
        <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">🔥 Treenistriikki</div>
          <div className="text-lg font-semibold text-white">
            {workoutStreakWeeks} viikko{workoutStreakWeeks === 1 ? '' : 'a'} putkeen
          </div>
        </div>
        <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-slate-400">⚖️ Painostriikki</div>
          <div className="text-lg font-semibold text-white">
            {weightStreakDays} päivä{weightStreakDays === 1 ? '' : 'ä'} putkeen
          </div>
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

      <div className="mt-3">
        <SupplementsCard
          entries={supplementEntries}
          streakDays={supplementStreakDays}
          onAdd={async (name, amount, unit) => {
            await apiFetch('/supplement-entries', {
              method: 'POST',
              body: JSON.stringify({ date: today, name, amount, unit }),
            });
            loadSupplements();
          }}
          onRemove={async (id) => {
            await apiFetch(`/supplement-entries/${id}`, { method: 'DELETE' });
            loadSupplements();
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
