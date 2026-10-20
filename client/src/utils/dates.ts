export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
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
