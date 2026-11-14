import { useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { getExercises } from '../api/exercises';
import { cachedGet } from '../api/cache';
import { Layout } from '../components/Layout';
import { LineChart } from '../components/LineChart';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { ProgressOverview } from '../components/ProgressOverview';
import { addDaysIso, todayIso } from '../utils/dates';
import { aiContextNote } from '../utils/aiContextNote';
import type { Exercise, ExerciseHistoryPoint, FoodEntry, ProgressSummary, WeightEntry, Workout } from '../types';

const WEIGHT_HISTORY_DAYS = 180;
const HEATMAP_WEEKS = 16;
const RECAP_WINDOW_DAYS = 30;

// Epley estimated 1-rep max — same formula the server's progress trend
// uses (server/src/utils/progress.ts), so this chart matches the overview.
const e1rm = (weightKg: number, reps: number) => weightKg * (1 + reps / 30);

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' });
}

interface Recap {
  workoutCount: number;
  weightChangeKg: number | null;
  avgKcalPerDay: number | null;
}

function RecapTile({ title, recap }: { title: string; recap: Recap }) {
  return (
    <div className="flex-1 rounded-2xl border border-sand-200 bg-sand-50 p-4">
      <div className="mb-2 text-xs text-ink-muted">{title}</div>
      <div className="space-y-1 text-sm text-ink">
        <div>
          🏋️ {recap.workoutCount} treeni{recap.workoutCount === 1 ? '' : 'ä'}
        </div>
        {recap.weightChangeKg !== null && (
          <div>
            ⚖️ {recap.weightChangeKg > 0 ? '+' : ''}
            {recap.weightChangeKg.toFixed(1)} kg
          </div>
        )}
        {recap.avgKcalPerDay !== null && <div>🔥 {Math.round(recap.avgKcalPerDay)} kcal/pv ka.</div>}
        {recap.workoutCount === 0 && recap.weightChangeKg === null && recap.avgKcalPerDay === null && (
          <div className="text-ink-faint">Ei dataa</div>
        )}
      </div>
    </div>
  );
}

export function ProgressPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exerciseId, setExerciseId] = useState('');
  const [history, setHistory] = useState<ExerciseHistoryPoint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [progress, setProgress] = useState<ProgressSummary | null>(null);
  const exerciseSelectRef = useRef<HTMLSelectElement>(null);

  const [weightHistory, setWeightHistory] = useState<WeightEntry[]>([]);
  const [activityWorkouts, setActivityWorkouts] = useState<Workout[]>([]);
  const [recapWeight, setRecapWeight] = useState<WeightEntry[]>([]);
  const [recapFood, setRecapFood] = useState<FoodEntry[]>([]);

  const [insight, setInsight] = useState<string | null>(null);
  const [insightNote, setInsightNote] = useState<string | null>(null);
  const [insightError, setInsightError] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);
  const [insightExpanded, setInsightExpanded] = useState(false);
  const INSIGHT_PREVIEW_CHARS = 220;

  useEffect(() => {
    getExercises((exercises) => {
      setExercises(exercises);
      setExerciseId((prev) => prev || exercises[0]?._id || '');
    });

    cachedGet<ProgressSummary>('/workouts/progress', setProgress);

    const to = todayIso();
    const from = new Date();
    from.setDate(from.getDate() - (WEIGHT_HISTORY_DAYS - 1));
    apiFetch<{ weightEntries: WeightEntry[] }>(
      `/weight-entries?from=${from.toISOString().slice(0, 10)}&to=${to}`
    ).then((res) => setWeightHistory([...res.weightEntries].reverse()));

    // One wide workout fetch covers both the activity heatmap (16 weeks)
    // and the 30-day recap's workout count, since the heatmap window is
    // wider than the recap window.
    const heatmapFrom = addDaysIso(to, -(HEATMAP_WEEKS * 7 - 1));
    apiFetch<{ workouts: Workout[] }>(`/workouts?from=${heatmapFrom}&to=${to}`).then((res) =>
      setActivityWorkouts(res.workouts)
    );

    const recapFrom = addDaysIso(to, -(RECAP_WINDOW_DAYS - 1));
    apiFetch<{ weightEntries: WeightEntry[] }>(`/weight-entries?from=${recapFrom}&to=${to}`).then((res) =>
      setRecapWeight(res.weightEntries)
    );
    apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${recapFrom}&to=${to}`).then((res) =>
      setRecapFood(res.foodEntries)
    );
  }, []);

  useEffect(() => {
    if (!exerciseId) return;
    setInsight(null);
    setInsightError(null);
    setInsightExpanded(false);
    setLoadingHistory(true);
    apiFetch<{ history: ExerciseHistoryPoint[] }>(`/workouts/history?exerciseId=${exerciseId}`)
      .then((res) => setHistory(res.history))
      .finally(() => setLoadingHistory(false));
  }, [exerciseId]);

  const activeWorkoutDates = new Set(
    activityWorkouts.filter((w) => w.status === 'done').map((w) => w.date.slice(0, 10))
  );

  function computeRecap(days: number): Recap {
    const from = addDaysIso(todayIso(), -(days - 1));
    const workoutCount = activityWorkouts.filter((w) => w.status === 'done' && w.date.slice(0, 10) >= from).length;

    const weightInRange = recapWeight
      .filter((w) => w.date.slice(0, 10) >= from)
      .sort((a, b) => a.date.localeCompare(b.date));
    const weightChangeKg =
      weightInRange.length >= 2
        ? weightInRange[weightInRange.length - 1].weightKg - weightInRange[0].weightKg
        : null;

    const kcalByDay = new Map<string, number>();
    for (const f of recapFood) {
      const day = f.date.slice(0, 10);
      if (day < from) continue;
      kcalByDay.set(day, (kcalByDay.get(day) ?? 0) + (f.per100g.kcal * f.quantityGrams) / 100);
    }
    const avgKcalPerDay =
      kcalByDay.size > 0 ? Array.from(kcalByDay.values()).reduce((a, b) => a + b, 0) / kcalByDay.size : null;

    return { workoutCount, weightChangeKg, avgKcalPerDay };
  }

  const recap7 = computeRecap(7);
  const recap30 = computeRecap(30);

  const selectedExercise = exercises.find((e) => e._id === exerciseId) ?? null;
  const category = selectedExercise?.category ?? 'other';

  const dates = history.map((h) => shortDate(h.date));
  const maxWeight = history.map((h) => Math.max(0, ...h.sets.map((s) => s.weightKg ?? 0)));
  const maxReps = history.map((h) => Math.max(0, ...h.sets.map((s) => s.reps ?? 0)));
  const totalMinutes = history.map((h) => h.sets.reduce((sum, s) => sum + (s.minutes ?? 0), 0));
  const bestE1rm = history.map((h) => Math.round(Math.max(0, ...h.sets.map((s) => e1rm(s.weightKg ?? 0, s.reps ?? 0)))));
  const hasWeight = maxWeight.some((w) => w > 0);
  const totalKcal = history.map((h) => h.sets.reduce((sum, s) => sum + (s.kcal ?? 0), 0));

  async function analyzeProgress() {
    if (!exerciseId || loadingInsight) return;
    setLoadingInsight(true);
    setInsightError(null);
    setInsightExpanded(false);
    try {
      const res = await apiFetch<{ insight: string; contextUpdatedAt?: string | null }>('/ai/progress-insight', {
        method: 'POST',
        body: JSON.stringify({ exerciseId }),
      });
      setInsight(res.insight);
      setInsightNote(aiContextNote(res.contextUpdatedAt));
    } catch (err) {
      setInsightError(err instanceof ApiError ? err.message : 'Analyysi epäonnistui');
    } finally {
      setLoadingInsight(false);
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <span>📈</span> Kehitys
      </h1>

      <div className="mb-3 flex gap-3">
        <RecapTile title="📊 Viimeiset 7 päivää" recap={recap7} />
        <RecapTile title="📊 Viimeiset 30 päivää" recap={recap30} />
      </div>

      <div className="mb-6 rounded-2xl border border-sand-200 bg-sand-50 p-4">
        <div className="mb-2 text-xs text-ink-muted">📅 Aktiivisuus ({HEATMAP_WEEKS} viikkoa)</div>
        <ActivityHeatmap activeDates={activeWorkoutDates} weeks={HEATMAP_WEEKS} />
        <p className="mt-2 text-[11px] text-ink-faint">Vihreä = tehty treeni sinä päivänä.</p>
      </div>

      {progress && (
        <ProgressOverview
          summary={progress}
          onSelect={(id) => {
            setExerciseId(id);
            exerciseSelectRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
      )}

      <select
        ref={exerciseSelectRef}
        value={exerciseId}
        onChange={(e) => setExerciseId(e.target.value)}
        className="mb-4 w-full rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-ink outline-none focus:border-terracotta/60"
      >
        {exercises.map((ex) => (
          <option key={ex._id} value={ex._id} className="bg-white">
            {ex.name}
          </option>
        ))}
      </select>

      {loadingHistory && <p className="text-sm text-ink-muted">Ladataan...</p>}

      {!loadingHistory && history.length === 0 && (
        <p className="rounded-2xl border border-sand-200 bg-sand-50 p-4 text-sm text-ink-muted">
          Ei kirjattua historiaa tälle liikkeelle vielä.
        </p>
      )}

      {!loadingHistory && history.length > 0 && (
        <>
          {category === 'cardio' ? (
            <>
              <div className="mb-3 rounded-2xl border border-sand-200 bg-sand-50 p-4">
                <div className="mb-2 text-xs text-ink-muted">⏱️ Minuutit per kerta</div>
                <LineChart values={totalMinutes} labels={dates} />
              </div>
              <div className="mb-4 rounded-2xl border border-sand-200 bg-sand-50 p-4">
                <div className="mb-2 text-xs text-ink-muted">🔥 Kcal per kerta</div>
                <LineChart values={totalKcal} labels={dates} />
              </div>
            </>
          ) : category === 'bodyweight' ? (
            <div className="mb-4 rounded-2xl border border-sand-200 bg-sand-50 p-4">
              <div className="mb-2 text-xs text-ink-muted">🔁 Parhaat toistot per kerta</div>
              <LineChart values={maxReps} labels={dates} />
            </div>
          ) : (
            <>
              {hasWeight && (
                <div className="mb-3 rounded-2xl border border-sand-200 bg-sand-50 p-4">
                  <div className="mb-0.5 text-xs text-ink-muted">💪 Voima: arvioitu maksimi (1RM, kg)</div>
                  <div className="mb-2 text-[11px] text-ink-faint">Paino ja toistot yhdistettynä, paras sarja</div>
                  <LineChart values={bestE1rm} labels={dates} color="#28392C" />
                </div>
              )}
              <div className="mb-3 rounded-2xl border border-sand-200 bg-sand-50 p-4">
                <div className="mb-2 text-xs text-ink-muted">🏋️ Paras paino (kg) per kerta</div>
                <LineChart values={maxWeight} labels={dates} />
              </div>
              <div className="mb-4 rounded-2xl border border-sand-200 bg-sand-50 p-4">
                <div className="mb-2 text-xs text-ink-muted">🔁 Parhaat toistot per kerta</div>
                <LineChart values={maxReps} labels={dates} color="#3E5842" />
              </div>
            </>
          )}

          <button
            onClick={analyzeProgress}
            disabled={loadingInsight}
            className="mb-4 w-full rounded-xl border border-terracotta/40 bg-sand-50 py-2.5 text-sm font-medium text-terracotta transition hover:border-terracotta/70 disabled:opacity-50"
          >
            {loadingInsight ? 'Analysoidaan...' : '✨ Analysoi kehitys'}
          </button>
          {insightError && <p className="mb-4 text-sm text-red-600">{insightError}</p>}
          {insight && (
            <div className="mb-4 rounded-2xl border border-terracotta/40 bg-sand-50 p-4">
              <p className={`whitespace-pre-line text-sm text-ink ${!insightExpanded ? 'line-clamp-4' : ''}`}>
                {insight}
              </p>
              {insight.length > INSIGHT_PREVIEW_CHARS && (
                <button
                  onClick={() => setInsightExpanded((v) => !v)}
                  className="mt-2 text-xs font-medium text-terracotta hover:text-terracotta-300"
                >
                  {insightExpanded ? 'Näytä vähemmän' : 'Lue lisää'}
                </button>
              )}
              {insightNote && <p className="mt-2 text-[11px] text-ink-faint">🧠 {insightNote}</p>}
            </div>
          )}
        </>
      )}

      <h2 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-ink">
        <span>⚖️</span> Paino
      </h2>
      {weightHistory.length === 0 ? (
        <p className="rounded-2xl border border-sand-200 bg-sand-50 p-4 text-sm text-ink-muted">
          Ei painohistoriaa viimeisen {WEIGHT_HISTORY_DAYS} päivän ajalta.
        </p>
      ) : (
        <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <LineChart
            values={weightHistory.map((w) => w.weightKg)}
            labels={weightHistory.map((w) => shortDate(w.date))}
            color="#3E5842"
          />
        </div>
      )}
    </Layout>
  );
}
