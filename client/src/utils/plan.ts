import type { PlanTarget } from '../types';

const fmt = (n: number) => String(n).replace('.', ',');

// "3 × 8–10 @ 80 kg", "3 × 15–20", "30 min" — same as the plan text format.
export function formatTarget(t: PlanTarget): string {
  if (t.minutes !== undefined && t.minutes !== null) return `${fmt(t.minutes)} min`;
  const reps = t.repsMax === undefined || t.repsMin === t.repsMax ? `${t.repsMin}` : `${t.repsMin}–${t.repsMax}`;
  return `${t.sets} × ${reps}${t.weightKg !== undefined && t.weightKg !== null ? ` @ ${fmt(t.weightKg)} kg` : ''}`;
}

export function daysSinceLabel(days: number | null): string {
  if (days === null) return 'ei vielä tehty';
  if (days === 0) return 'tehty tänään';
  if (days === 1) return 'viimeksi eilen';
  return `viimeksi ${days} pv sitten`;
}

// Copies text that is still being fetched. iOS Safari only allows clipboard
// writes inside the tap's gesture, which an awaited fetch would end — a
// ClipboardItem built from the promise keeps the gesture. Falls back to a
// plain writeText; returns false if the browser refused both.
export async function copyAsync(textPromise: Promise<string>): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({ 'text/plain': textPromise.then((t) => new Blob([t], { type: 'text/plain' })) }),
      ]);
      return true;
    }
  } catch {
    // fall through to writeText
  }
  try {
    await navigator.clipboard.writeText(await textPromise);
    return true;
  } catch {
    return false;
  }
}
