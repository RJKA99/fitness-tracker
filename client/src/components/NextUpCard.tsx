import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { startPlanWorkout, type ActivePlanResponse } from '../api/plans';
import { daysSinceLabel } from '../utils/plan';

// Tänään's "Seuraavaksi" card: the plan workout that has gone longest
// without being done (rotation, spec §7), plus the others to pick from.
export function NextUpCard({ data, weekWorkoutCount }: { data: ActivePlanResponse; weekWorkoutCount: number }) {
  const navigate = useNavigate();
  const [showOthers, setShowOthers] = useState(false);
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plan = data.plan!;
  const [next, ...others] = data.nextUp;
  if (!next) return null;

  async function start(key: string) {
    if (startingKey) return;
    setStartingKey(key);
    setError(null);
    try {
      const workout = await startPlanWorkout(plan._id, key);
      navigate(`/treeni/${workout._id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Treenin aloitus epäonnistui');
      setStartingKey(null);
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-terracotta/40 bg-sand-50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-ink-muted">📋 Seuraavaksi · {plan.name}</div>
          <div className="text-lg font-semibold text-ink">{next.name}</div>
          <div className="text-xs text-ink-muted">{daysSinceLabel(next.daysSince)}</div>
        </div>
        <button
          onClick={() => start(next.key)}
          disabled={startingKey !== null}
          className="shrink-0 rounded-xl bg-forest px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {startingKey === next.key ? '...' : 'Aloita'}
        </button>
      </div>
      {plan.pace && (
        <div className="mt-2 text-xs text-ink-muted">
          Tällä viikolla {weekWorkoutCount} / {plan.pace.min}–{plan.pace.max} treeniä
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {others.length > 0 && (
        <>
          <button
            onClick={() => setShowOthers((v) => !v)}
            className="-ml-2 mt-1 px-2 py-2 text-xs font-medium text-terracotta"
          >
            {showOthers ? '▾' : '▸'} Valitse toinen
          </button>
          {showOthers && (
            <div className="space-y-1">
              {others.map((o) => (
                <div key={o.key} className="flex items-center justify-between gap-2 border-t border-sand-200 pt-1">
                  <div className="min-w-0">
                    <div className="truncate text-sm text-ink">{o.name}</div>
                    <div className="text-[11px] text-ink-muted">{daysSinceLabel(o.daysSince)}</div>
                  </div>
                  <button
                    onClick={() => start(o.key)}
                    disabled={startingKey !== null}
                    className="shrink-0 px-3 py-2 text-sm font-medium text-forest disabled:opacity-50"
                  >
                    {startingKey === o.key ? '...' : 'Aloita'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
