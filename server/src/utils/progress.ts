// Progress scoring for /kehitys. Three layers:
//
// 1. Session score — one number per exercise per workout, so weight and
//    reps are judged together instead of as two separate charts:
//    - weighted lifts: best estimated 1-rep max over the session's sets
//      (Epley: kg × (1 + reps/30)) — 80×10 and 90×6 both ≈ 107 kg, so
//      adding reps at the same weight counts as progress too
//    - reps-only (bodyweight, or a lift never logged with weight): best set's reps
//    - cardio: total kcal (minutes when kcal isn't logged)
//
// 2. Trend — a Theil–Sen slope (median of all pairwise slopes) of ln(score)
//    over time, within the last WINDOW_DAYS. Working in log space makes it
//    a % rate that's comparable across exercises (+5 kg on a 40 kg curl is
//    more progress than +5 kg on a 140 kg leg press); the median makes one
//    odd session (a light day, a different machine) unable to swing it.
//    The raw rate is then shrunk towards 0 by n/(n+SHRINK_K): with two
//    sessions you get 40% of the raw rate, with ten ~77%, so a lucky
//    second session doesn't make an exercise the "fastest progressing".
//
// 3. Overall — a weighted mean of exercise trends (each clamped to
//    ±RATE_CLAMP so one outlier can't dominate), weighted by √sessions ×
//    recency, so frequently and recently trained exercises count most.

export type ProgressMetric = 'e1rm' | 'reps' | 'kcal' | 'minutes';
export type ProgressStatus = 'progressing' | 'plateau' | 'declining' | 'paused' | 'insufficient';

interface SetLike {
  weightKg?: number | null;
  reps?: number | null;
  minutes?: number | null;
  kcal?: number | null;
}

export interface SessionInput {
  date: Date;
  sets: SetLike[];
}

export interface ExerciseProgress {
  metric: ProgressMetric;
  sessions: number;
  lastDate: string;
  daysSinceLast: number;
  current: number;
  best: number;
  // Raw Theil–Sen trend and the shrunk value used for ranking, both as % per 30 days.
  rawRatePerMonth: number | null;
  ratePerMonth: number | null;
  sessionsSinceBest: number;
  status: ProgressStatus;
  // Fewer than CONFIDENT_SESSIONS sessions in the window: the trend is shown
  // but marked preliminary and kept out of the fastest/lagging highlights —
  // two sessions on different equipment (20 kg → 55 kg) can't top the list.
  confident: boolean;
  weight: number;
}

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 90;
const MIN_SPAN_DAYS = 7;
const SHRINK_K = 3;
const CONFIDENT_SESSIONS = 3;
const PAUSED_AFTER_DAYS = 21;
const PLATEAU_SESSIONS = 3;
const FLAT_BAND = 1; // %/month treated as "no change"
export const RATE_CLAMP = 30;

export const e1rm = (weightKg: number, reps: number) => weightKg * (1 + reps / 30);

export function chooseMetric(category: string, sessions: SessionInput[]): ProgressMetric {
  if (category === 'cardio') {
    return sessions.some((s) => s.sets.some((x) => (x.kcal ?? 0) > 0)) ? 'kcal' : 'minutes';
  }
  if (category === 'bodyweight') return 'reps';
  return sessions.some((s) => s.sets.some((x) => (x.weightKg ?? 0) > 0)) ? 'e1rm' : 'reps';
}

export function sessionScore(metric: ProgressMetric, sets: SetLike[]): number {
  switch (metric) {
    case 'e1rm':
      return Math.max(0, ...sets.map((s) => e1rm(s.weightKg ?? 0, s.reps ?? 0)));
    case 'reps':
      return Math.max(0, ...sets.map((s) => s.reps ?? 0));
    case 'kcal':
      return sets.reduce((sum, s) => sum + (s.kcal ?? 0), 0);
    case 'minutes':
      return sets.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Theil–Sen slope of ln(score) per day; null if there's no pair of distinct days.
function logSlopePerDay(points: { day: number; score: number }[]): number | null {
  const slopes: number[] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dt = points[j].day - points[i].day;
      if (dt === 0) continue;
      slopes.push((Math.log(points[j].score) - Math.log(points[i].score)) / dt);
    }
  }
  return slopes.length ? median(slopes) : null;
}

const toMonthlyPct = (slopePerDay: number) => (Math.exp(slopePerDay * 30) - 1) * 100;
const round1 = (n: number) => Math.round(n * 10) / 10;

// `sessions` must be chronological and already limited to finished workouts.
export function exerciseProgress(category: string, sessions: SessionInput[], now = new Date()): ExerciseProgress | null {
  const metric = chooseMetric(category, sessions);
  const scored = sessions
    .map((s) => ({ date: s.date, score: sessionScore(metric, s.sets) }))
    .filter((s) => s.score > 0);
  if (scored.length === 0) return null;

  const last = scored[scored.length - 1];
  const best = Math.max(...scored.map((s) => s.score));
  const bestIdx = scored.map((s) => s.score).lastIndexOf(best);
  const daysSinceLast = Math.floor((now.getTime() - last.date.getTime()) / DAY_MS);

  const windowStart = now.getTime() - WINDOW_DAYS * DAY_MS;
  const recent = scored
    .filter((s) => s.date.getTime() >= windowStart)
    .map((s) => ({ day: Math.floor(s.date.getTime() / DAY_MS), score: s.score }));
  const span = recent.length ? recent[recent.length - 1].day - recent[0].day : 0;

  let rawRatePerMonth: number | null = null;
  let ratePerMonth: number | null = null;
  if (recent.length >= 2 && span >= MIN_SPAN_DAYS) {
    const slope = logSlopePerDay(recent);
    if (slope !== null) {
      rawRatePerMonth = toMonthlyPct(slope);
      ratePerMonth = rawRatePerMonth * (recent.length / (recent.length + SHRINK_K));
    }
  }

  const sessionsSinceBest = scored.length - 1 - bestIdx;
  let status: ProgressStatus;
  if (ratePerMonth === null) status = 'insufficient';
  else if (daysSinceLast > PAUSED_AFTER_DAYS) status = 'paused';
  else if (ratePerMonth < -FLAT_BAND) status = 'declining';
  else if (ratePerMonth <= FLAT_BAND || sessionsSinceBest >= PLATEAU_SESSIONS) status = 'plateau';
  else status = 'progressing';

  return {
    metric,
    sessions: scored.length,
    lastDate: last.date.toISOString(),
    daysSinceLast,
    current: round1(last.score),
    best: round1(best),
    rawRatePerMonth: rawRatePerMonth === null ? null : round1(rawRatePerMonth),
    ratePerMonth: ratePerMonth === null ? null : round1(ratePerMonth),
    sessionsSinceBest,
    status,
    confident: ratePerMonth !== null && recent.length >= CONFIDENT_SESSIONS,
    // Overall-index weight: √sessions in the window, decaying by half every ~3 weeks without training it.
    weight: ratePerMonth === null ? 0 : Math.sqrt(recent.length) * Math.exp(-daysSinceLast / 30),
  };
}

// Reps-only (bodyweight) exercises are maintenance work — done to train
// without a gym, not to chase ever-higher rep counts — so they don't count
// towards the overall rate (the page lists them separately).
export function overallRate(
  items: { metric: ProgressMetric; ratePerMonth: number | null; weight: number }[]
): number | null {
  let sum = 0;
  let total = 0;
  for (const { metric, ratePerMonth, weight } of items) {
    if (metric === 'reps' || ratePerMonth === null || weight <= 0) continue;
    sum += Math.max(-RATE_CLAMP, Math.min(RATE_CLAMP, ratePerMonth)) * weight;
    total += weight;
  }
  return total > 0 ? round1(sum / total) : null;
}
