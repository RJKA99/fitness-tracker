import { addDaysIso, mondayOfIso, todayIso } from '../utils/dates';

// A GitHub-style consistency grid: one column per Monday-start week, one
// cell per day within it. Purely a visualization of dates already present
// in `activeDates` — no new data fetching here.
export function ActivityHeatmap({ activeDates, weeks = 16 }: { activeDates: Set<string>; weeks?: number }) {
  const thisWeekStart = mondayOfIso(todayIso());
  const today = todayIso();

  const columns: string[][] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const weekStart = addDaysIso(thisWeekStart, -w * 7);
    columns.push(Array.from({ length: 7 }, (_, d) => addDaysIso(weekStart, d)));
  }

  return (
    <div className="flex gap-[3px] overflow-x-auto pb-1">
      {columns.map((week) => (
        <div key={week[0]} className="flex flex-col gap-[3px]">
          {week.map((iso) => {
            const isFuture = iso > today;
            const isActive = activeDates.has(iso);
            return (
              <div
                key={iso}
                title={iso}
                className={`h-[13px] w-[13px] rounded-[3px] ${
                  isFuture ? 'bg-transparent' : isActive ? 'bg-emerald-400' : 'bg-white/5'
                }`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
