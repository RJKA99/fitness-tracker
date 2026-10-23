import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { Layout } from '../components/Layout';
import { LineChart } from '../components/LineChart';
import { ActivityHeatmap } from '../components/ActivityHeatmap';
import { addDaysIso, todayIso } from '../utils/dates';
import type { Exercise, ExerciseHistoryPoint, FoodEntry, WeightEntry, Workout } from '../types';

const WEIGHT_HISTORY_DAYS = 180;
const HEATMAP_WEEKS = 16;
const RECAP_WINDOW_DAYS = 30;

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
    <div className="flex-1 rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="mb-2 text-xs text-slate-400">{title}</div>
      <div className="space-y-1 text-sm text-white">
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
          <div className="text-slate-500">Ei dataa</div>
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

  const [weightHistory, setWeightHistory] = useState<WeightEntry[]>([]);
  const [activityWorkouts, setActivityWorkouts] = useState<Workout[]>([]);
  const [recapWeight, setRecapWeight] = useState<WeightEntry[]>([]);
  const [recapFood, setRecapFood] = useState<FoodEntry[]>([]);

  const [insight, setInsight] = useState<string | null>(null);
  const [insightError, setInsightError] = useState<string | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);
  const [insightExpanded, setInsightExpanded] = useState(false);
  const INSIGHT_PREVIEW_CHARS = 220;

  useEffect(() => {
    apiFetch<{ exercises: Exercise[] }>('/exercises').then((res) => {
      setExercises(res.exercises);
      setExerciseId((prev) => prev || res.exercises[0]?._id || '');
    });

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
  const totalKcal = history.map((h) => h.sets.reduce((sum, s) => sum + (s.kcal ?? 0), 0));

  async function analyzeProgress() {
    if (!exerciseId || loadingInsight) return;
    setLoadingInsight(true);
    setInsightError(null);
    setInsightExpanded(false);
    try {
      const res = await apiFetch<{ insight: string }>('/ai/progress-insight', {
        method: 'POST',
        body: JSON.stringify({ exerciseId }),
      });
      setInsight(res.insight);
    } catch (err) {
      setInsightError(err instanceof ApiError ? err.message : 'Analyysi epäonnistui');
    } finally {
      setLoadingInsight(false);
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-white">
        <span>📈</span> Kehitys
      </h1>

      <div className="mb-3 flex gap-3">
        <RecapTile title="📊 Viimeiset 7 päivää" recap={recap7} />
        <RecapTile title="📊 Viimeiset 30 päivää" recap={recap30} />
      </div>

      <div className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="mb-2 text-xs text-slate-400">📅 Aktiivisuus ({HEATMAP_WEEKS} viikkoa)</div>
        <ActivityHeatmap activeDates={activeWorkoutDates} weeks={HEATMAP_WEEKS} />
        <p className="mt-2 text-[11px] text-slate-500">Vihreä = tehty treeni sinä päivänä.</p>
      </div>

      <select
        value={exerciseId}
        onChange={(e) => setExerciseId(e.target.value)}
        className="mb-4 w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-emerald-500/60"
      >
        {exercises.map((ex) => (
          <option key={ex._id} value={ex._id} className="bg-slate-900">
            {ex.name}
          </option>
        ))}
      </select>

      {loadingHistory && <p className="text-sm text-slate-400">Ladataan...</p>}

      {!loadingHistory && history.length === 0 && (
        <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-400">
          Ei kirjattua historiaa tälle liikkeelle vielä.
        </p>
      )}

      {!loadingHistory && history.length > 0 && (
        <>
          {category === 'cardio' ? (
            <>
              <div className="mb-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-2 text-xs text-slate-400">⏱️ Minuutit per kerta</div>
                <LineChart values={totalMinutes} labels={dates} />
              </div>
              <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-2 text-xs text-slate-400">🔥 Kcal per kerta</div>
                <LineChart values={totalKcal} labels={dates} />
              </div>
            </>
          ) : category === 'bodyweight' ? (
            <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="mb-2 text-xs text-slate-400">🔁 Parhaat toistot per kerta</div>
              <LineChart values={maxReps} labels={dates} />
            </div>
          ) : (
            <>
              <div className="mb-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-2 text-xs text-slate-400">🏋️ Paras paino (kg) per kerta</div>
                <LineChart values={maxWeight} labels={dates} />
              </div>
              <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-2 text-xs text-slate-400">🔁 Parhaat toistot per kerta</div>
                <LineChart values={maxReps} labels={dates} color="#38bdf8" />
              </div>
            </>
          )}

          <button
            onClick={analyzeProgress}
            disabled={loadingInsight}
            className="mb-4 w-full rounded-xl border border-emerald-500/40 bg-white/5 py-2.5 text-sm font-medium text-emerald-400 transition hover:border-emerald-500/70 disabled:opacity-50"
          >
            {loadingInsight ? 'Analysoidaan...' : '✨ Analysoi kehitys'}
          </button>
          {insightError && <p className="mb-4 text-sm text-red-400">{insightError}</p>}
          {insight && (
            <div className="mb-4 rounded-2xl border border-emerald-500/40 bg-white/5 p-4">
              <p className={`whitespace-pre-line text-sm text-slate-200 ${!insightExpanded ? 'line-clamp-4' : ''}`}>
                {insight}
              </p>
              {insight.length > INSIGHT_PREVIEW_CHARS && (
                <button
                  onClick={() => setInsightExpanded((v) => !v)}
                  className="mt-2 text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  {insightExpanded ? 'Näytä vähemmän' : 'Lue lisää'}
                </button>
              )}
            </div>
          )}
        </>
      )}

      <h2 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-white">
        <span>⚖️</span> Paino
      </h2>
      {weightHistory.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-400">
          Ei painohistoriaa viimeisen {WEIGHT_HISTORY_DAYS} päivän ajalta.
        </p>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <LineChart
            values={weightHistory.map((w) => w.weightKg)}
            labels={weightHistory.map((w) => shortDate(w.date))}
            color="#38bdf8"
          />
        </div>
      )}
    </Layout>
  );
}
