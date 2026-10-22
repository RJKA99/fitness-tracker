// Uses the device's local calendar date, not UTC — toISOString() would
// return the wrong date for part of the day in any positive UTC offset
// (e.g. Finland, 00:00-03:00 local), which made "today" mismatch dates
// picked via <input type="date"> (always local) and caused today's planned
// workout to vanish from the home screen until the UTC day caught up.
export function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Monday-start week/month boundaries, in local calendar terms (see todayIso).
export function startOfWeekIso(): string {
  const d = new Date();
  const mondayOffset = (d.getDay() + 6) % 7; // Sunday=0 -> 6, Monday=1 -> 0
  d.setDate(d.getDate() - mondayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function startOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric', year: 'numeric' });
}

export const WEEKDAY_LABELS = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'];

export interface CalendarCell {
  iso: string;
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export function monthLabel(year: number, month: number): string {
  const label = new Date(Date.UTC(year, month, 1)).toLocaleDateString('fi-FI', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const DAY_GENITIVES: Record<number, string> = {
  2: 'kahden',
  3: 'kolmen',
  4: 'neljän',
  5: 'viiden',
  6: 'kuuden',
  7: 'seitsemän',
  8: 'kahdeksan',
  9: 'yhdeksän',
  10: 'kymmenen',
};

export function relativeDayLabel(iso: string): string {
  const todayMs = new Date(todayIso()).getTime();
  const targetMs = new Date(iso.slice(0, 10)).getTime();
  const diffDays = Math.round((targetMs - todayMs) / 86400000);

  if (diffDays === 0) return 'tänään';
  if (diffDays === 1) return 'huomenna';
  if (diffDays < 0) return formatDate(iso);
  return DAY_GENITIVES[diffDays] ? `${DAY_GENITIVES[diffDays]} päivän kuluttua` : `${diffDays} päivän kuluttua`;
}

export function getMonthGrid(year: number, month: number): CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const firstWeekday = (firstOfMonth.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(firstOfMonth);
  start.setUTCDate(start.getUTCDate() - firstWeekday);

  const todayStr = todayIso();
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    cells.push({
      iso,
      day: d.getUTCDate(),
      isCurrentMonth: d.getUTCMonth() === month,
      isToday: iso === todayStr,
      isFuture: iso > todayStr,
    });
  }
  return cells;
}
