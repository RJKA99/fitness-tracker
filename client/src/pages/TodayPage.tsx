import { useLayoutEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { cachedGet } from '../api/cache';
import { activePlanPath, type ActivePlanResponse } from '../api/plans';
import { NextUpCard } from '../components/NextUpCard';
import { useAuth } from '../context/AuthContext';
import { Layout } from '../components/Layout';
import { WeightCard } from '../components/WeightCard';
import { StepsCard } from '../components/StepsCard';
import { SupplementsCard } from '../components/SupplementsCard';
import { useRefetchOnForeground } from '../hooks/useRefetchOnForeground';
import { getActiveWorkout } from '../utils/activeWorkout';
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
  const [planData, setPlanData] = useState<ActivePlanResponse | null>(null);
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
    cachedGet<{ weightEntries: WeightEntry[] }>(
      `/weight-entries?from=${streakFrom.toISOString().slice(0, 10)}&to=${today}`,
      (res) => {
        setWeight(res.weightEntries[0] ?? null);
        const dates = new Set(res.weightEntries.map((e) => e.date.slice(0, 10)));
        setWeightStreakDays(computeDayStreak(dates, today));
      }
    );
    cachedGet<{ stepEntries: StepEntry[] }>(`/step-entries?from=${today}&to=${today}`, (res) =>
      setSteps(res.stepEntries[0] ?? null)
    );
  }

  function loadSupplements() {
    cachedGet<{ supplementEntries: SupplementEntry[] }>(`/supplement-entries?from=${today}&to=${today}`, (res) =>
      setSupplementEntries(res.supplementEntries)
    );
    // Separate wider fetch for the streak — the card itself only needs
    // today's entries, so this stays independent of loadSupplements' main
    // response instead of widening every call to this endpoint.
    const streakFrom = new Date();
    streakFrom.setDate(streakFrom.getDate() - STREAK_WINDOW_DAYS);
    cachedGet<{ supplementEntries: SupplementEntry[] }>(
      `/supplement-entries?from=${streakFrom.toISOString().slice(0, 10)}&to=${today}`,
      (res) => {
        const dates = new Set(res.supplementEntries.map((e) => e.date.slice(0, 10)));
        setSupplementStreakDays(computeDayStreak(dates, today));
      }
    );
  }

  function loadAll() {
    cachedGet<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`, (res) =>
      setFoodEntries(res.foodEntries)
    );
    loadMeasurements();
    loadSupplements();
    cachedGet<{ workouts: Workout[] }>(`/workouts?from=${today}&to=${today}`, (res) => setWorkouts(res.workouts));
    cachedGet<{ workout: Workout | null }>('/workouts/next', (res) => setNextWorkout(res.workout));
    cachedGet<ActivePlanResponse>(activePlanPath(), setPlanData);
    // One wide fetch covers the weekly/monthly "treenejä tehty" counts below
    // plus the weekly streak — weekStart can fall in the previous month
    // (e.g. early in the month, before that month's first Monday) and the
    // streak window is wider still, so take the earliest of the three.
    const streakFrom = new Date();
    streakFrom.setDate(streakFrom.getDate() - STREAK_WINDOW_DAYS);
    const streakFromIso = streakFrom.toISOString().slice(0, 10);
    const statsFrom = [weekStart, monthStart, streakFromIso].sort()[0];
    cachedGet<{ workouts: Workout[] }>(`/workouts?from=${statsFrom}&to=${today}`, (res) => {
      setRecentWorkouts(res.workouts);
      const doneWeekStarts = new Set(
        res.workouts.filter((w) => w.status === 'done').map((w) => mondayOfIso(w.date.slice(0, 10)))
      );
      setWorkoutStreakWeeks(computeWeekStreak(doneWeekStarts, today));
    });
    // An API key existing means the Apple Health Shortcuts sync has been set
    // up (see /profiili) — in that case steps shouldn't default to manual entry.
    cachedGet<{ apiKeys: ApiKeySummary[] }>('/api-keys', (res) => setHealthConnected(res.apiKeys.length > 0));
  }

  useLayoutEffect(loadAll, []); // eslint-disable-line react-hooks/exhaustive-deps

  // "Add to Home Screen" keeps this page's WebView suspended instead of
  // unmounting it, so this re-fetch on foreground is what catches changes
  // made elsewhere (e.g. food logged) while this tab was backgrounded.
  useRefetchOnForeground(loadAll);

  const totalKcal = foodEntries.reduce((sum, e) => sum + (e.per100g.kcal * e.quantityGrams) / 100, 0);
  const totalProtein = foodEntries.reduce((sum, e) => sum + (e.per100g.proteinG * e.quantityGrams) / 100, 0);
  const totalCarbs = foodEntries.reduce((sum, e) => sum + (e.per100g.carbsG * e.quantityGrams) / 100, 0);
  const totalFat = foodEntries.reduce((sum, e) => sum + (e.per100g.fatG * e.quantityGrams) / 100, 0);

  const activeWorkout = getActiveWorkout();
  const doneWorkouts = workouts.filter((w) => w.status !== 'planned');
  const plannedTodayWorkout = workouts.find((w) => w.status === 'planned') ?? null;
  const nextWorkoutIsToday = nextWorkout?.date.slice(0, 10) === today;

  const doneRecent = recentWorkouts.filter((w) => w.status === 'done');
  const weekWorkoutCount = doneRecent.filter((w) => w.date.slice(0, 10) >= weekStart).length;
  const monthWorkoutCount = doneRecent.filter((w) => w.date.slice(0, 10) >= monthStart).length;

  return (
    <Layout>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-bold text-ink">Tänään</h1>
        <div className="-mr-2 flex items-center text-sm">
          <Link to="/ohje" className="px-2 py-2 text-ink-faint transition hover:text-ink-soft">
            Ohjeet
          </Link>
          <Link to="/profiili" className="px-2 py-2 text-ink-faint transition hover:text-ink-soft">
            Profiili
          </Link>
          <button onClick={() => logout()} className="px-2 py-2 text-ink-faint transition hover:text-ink-soft">
            Kirjaudu ulos
          </button>
        </div>
      </div>

      {newRecords.length > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-100 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-700">🎉 Uusi ennätys!</span>
            <button onClick={() => setNewRecords([])} className="text-xs text-amber-700/70 hover:text-amber-700">
              Sulje
            </button>
          </div>
          <div className="space-y-0.5">
            {newRecords.map((r) => (
              <div key={r.exerciseId} className="text-sm text-ink">
                {r.exerciseName}: {r.value}
                {r.metric === 'weight' ? ' kg' : ' toistoa'}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex gap-3">
        <div className="flex-1 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="text-xs text-ink-muted">📈 Tällä viikolla</div>
          <div className="text-lg font-semibold text-ink">{weekWorkoutCount} treeni{weekWorkoutCount === 1 ? '' : 'ä'}</div>
        </div>
        <div className="flex-1 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="text-xs text-ink-muted">📈 Tässä kuussa</div>
          <div className="text-lg font-semibold text-ink">{monthWorkoutCount} treeni{monthWorkoutCount === 1 ? '' : 'ä'}</div>
        </div>
      </div>

      <div className="mb-4 flex gap-3">
        <div className="flex-1 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="text-xs text-ink-muted">🔥 Treenistriikki</div>
          <div className="text-lg font-semibold text-ink">
            {workoutStreakWeeks} viikko{workoutStreakWeeks === 1 ? '' : 'a'} putkeen
          </div>
        </div>
        <div className="flex-1 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="text-xs text-ink-muted">⚖️ Painostriikki</div>
          <div className="text-lg font-semibold text-ink">
            {weightStreakDays} päivä{weightStreakDays === 1 ? '' : 'ä'} putkeen
          </div>
        </div>
      </div>

      <div className="mb-4 rounded-2xl border border-sand-200 bg-sand-50 p-5">
        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold text-ink">{Math.round(totalKcal)}</span>
          <span className="text-sm text-ink-muted">kcal 🔥</span>
        </div>
        <div className="mt-1 text-sm text-ink-muted">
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

      {activeWorkout && (
        <Link
          to={`/treeni/${activeWorkout.id}`}
          className="mt-3 block rounded-2xl border border-forest/40 bg-forest-100 p-4 transition hover:border-forest/70"
        >
          <div className="text-xs text-forest-700">▶️ Treeni kesken</div>
          <div className="text-lg font-semibold text-ink">Jatka: {activeWorkout.name}</div>
        </Link>
      )}

      {planData?.plan && !activeWorkout && <NextUpCard data={planData} weekWorkoutCount={weekWorkoutCount} />}

      {plannedTodayWorkout && plannedTodayWorkout._id === activeWorkout?.id ? null : plannedTodayWorkout &&
        doneWorkouts.length === 0 ? (
        <Link
          to={`/treeni/${plannedTodayWorkout._id}`}
          className="mt-3 block rounded-2xl border border-terracotta/40 bg-sand-50 p-4 transition hover:border-terracotta/70"
        >
          <div className="text-xs text-ink-muted">🏋️ Treeni tänään</div>
          <div className="text-lg font-semibold text-ink">
            {plannedTodayWorkout.name || 'Treeni'} suunniteltu — ei vielä kirjattu
          </div>
        </Link>
      ) : (
        <div className="mt-3 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="text-xs text-ink-muted">🏋️ Treeni tänään</div>
          <div className="text-lg font-semibold text-ink">
            {doneWorkouts.length > 0 ? `${doneWorkouts.length} treeni(ä) kirjattu` : 'Ei treeniä'}
          </div>
        </div>
      )}

      {nextWorkout && nextWorkout._id === activeWorkout?.id ? null : nextWorkout && !nextWorkoutIsToday ? (
        <Link
          to={`/treeni/${nextWorkout._id}`}
          className="mt-3 block rounded-2xl border border-terracotta/40 bg-sand-50 p-4 transition hover:border-terracotta/70"
        >
          <div className="text-xs text-ink-muted">📅 Seuraava treeni</div>
          <div className="text-lg font-semibold text-ink">
            {nextWorkout.name || 'Treeni'} — {relativeDayLabel(nextWorkout.date)}
          </div>
        </Link>
      ) : !nextWorkout && !planData?.plan ? (
        <Link
          to="/treeni"
          className="mt-3 block rounded-2xl border border-sand-200 bg-sand-50 p-4 transition hover:border-sand-300"
        >
          <div className="text-xs text-ink-muted">📅 Seuraava treeni</div>
          <div className="text-sm text-ink-soft">Ei suunniteltuja treenejä — suunnittele uusi</div>
        </Link>
      ) : null}
    </Layout>
  );
}
