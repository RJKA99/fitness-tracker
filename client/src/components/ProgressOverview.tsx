import { useState } from 'react';
import type { ExerciseProgress, ProgressStatus, ProgressSummary } from '../types';

// Bars are scaled to ±BAR_RANGE %/month; anything beyond fills the bar.
const BAR_RANGE = 20;

const STATUS_LABEL: Record<ProgressStatus, string> = {
  progressing: 'Kehittyy',
  plateau: 'Tasaantunut',
  declining: 'Laskussa',
  paused: 'Tauolla',
  insufficient: 'Liian vähän dataa',
};

function formatRate(rate: number) {
  return `${rate > 0 ? '+' : ''}${rate.toFixed(1)} %/kk`;
}

// A bar that grows left (red) or right (green) from a centre line at 0.
function DivergingBar({ rate, height = 8 }: { rate: number; height?: number }) {
  const share = Math.min(Math.abs(rate), BAR_RANGE) / BAR_RANGE / 2;
  return (
    <div className="relative w-full overflow-hidden rounded-full bg-sand-200" style={{ height }}>
      <div
        className={`absolute top-0 h-full ${rate >= 0 ? 'bg-forest' : 'bg-terracotta'}`}
        style={rate >= 0 ? { left: '50%', width: `${share * 100}%` } : { right: '50%', width: `${share * 100}%` }}
      />
      <div className="absolute left-1/2 top-0 h-full w-px bg-ink-faint" />
    </div>
  );
}

function rateColor(rate: number) {
  return rate > 1 ? 'text-forest' : rate < -1 ? 'text-terracotta' : 'text-ink-muted';
}

export function ProgressOverview({
  summary,
  onSelect,
}: {
  summary: ProgressSummary;
  onSelect: (exerciseId: string) => void;
}) {
  const [showInsufficient, setShowInsufficient] = useState(false);

  // Reps-only exercises are maintenance (see server utils/progress.ts):
  // listed on their own, never in the highlights or overall rate.
  const maintenance = summary.exercises.filter((e) => e.metric === 'reps');
  const tracked = summary.exercises.filter((e) => e.metric !== 'reps');
  const rated = tracked.filter((e) => e.ratePerMonth !== null);
  const insufficient = tracked.filter((e) => e.ratePerMonth === null);

  // Highlights use only exercises with enough sessions to trust, and skip
  // paused ones — "lagging" should point at something you're still doing.
  const candidates = rated.filter((e) => e.confident && e.status !== 'paused');
  const fastest = candidates[0] ?? null;
  const slowest =
    candidates.length > 1
      ? [...candidates].sort(
          (a, b) => a.ratePerMonth! - b.ratePerMonth! || b.sessionsSinceBest - a.sessionsSinceBest
        )[0]
      : null;

  const overall = summary.overallRatePerMonth;

  return (
    <div className="mb-6 rounded-2xl border border-sand-200 bg-sand-50 p-4">
      <div className="mb-1 text-xs text-ink-muted">🚀 Kokonaiskehitys</div>
      {overall === null ? (
        <p className="text-sm text-ink-muted">
          Kehitystä voi arvioida, kun samaa liikettä on tehty vähintään kaksi kertaa viikon välein.
        </p>
      ) : (
        <>
          <div className="mb-2 flex items-baseline gap-2">
            <span className={`text-2xl font-bold ${rateColor(overall)}`}>
              {overall > 0 ? '+' : ''}
              {overall.toFixed(1)} %
            </span>
            <span className="text-sm text-ink-muted">kuukaudessa</span>
          </div>
          <DivergingBar rate={overall} height={12} />
          <div className="mt-1 flex justify-between text-[10px] text-ink-faint">
            <span>−{BAR_RANGE} %</span>
            <span>0</span>
            <span>+{BAR_RANGE} %</span>
          </div>

          {(fastest || slowest) && (
            <div className="mt-3 flex gap-2">
              {fastest && (
                <button
                  onClick={() => onSelect(fastest.exerciseId)}
                  className="min-w-0 flex-1 rounded-xl bg-forest-100 p-2.5 text-left"
                >
                  <div className="text-[11px] text-forest-700">🚀 Nopein kehitys</div>
                  <div className="truncate text-sm font-medium text-ink">{fastest.name}</div>
                  <div className="text-xs text-forest">{formatRate(fastest.ratePerMonth!)}</div>
                </button>
              )}
              {slowest && slowest.exerciseId !== fastest?.exerciseId && (
                <button
                  onClick={() => onSelect(slowest.exerciseId)}
                  className="min-w-0 flex-1 rounded-xl bg-sand-100 p-2.5 text-left"
                >
                  <div className="text-[11px] text-terracotta">🐢 Jää eniten jälkeen</div>
                  <div className="truncate text-sm font-medium text-ink">{slowest.name}</div>
                  <div className={`text-xs ${rateColor(slowest.ratePerMonth!)}`}>
                    {formatRate(slowest.ratePerMonth!)}
                    {slowest.sessionsSinceBest >= 2 && ` · ${slowest.sessionsSinceBest} krt ilman ennätystä`}
                  </div>
                </button>
              )}
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            {rated
              .filter((e) => e.confident)
              .map((e) => (
                <ProgressRow key={e.exerciseId} item={e} onSelect={onSelect} />
              ))}
          </div>
          {rated.some((e) => !e.confident) && (
            <>
              <div className="mb-2 mt-4 text-[11px] font-medium text-ink-faint">Alustavat (alle 3 kertaa)</div>
              <div className="space-y-2.5 opacity-70">
                {rated
                  .filter((e) => !e.confident)
                  .map((e) => (
                    <ProgressRow key={e.exerciseId} item={e} onSelect={onSelect} />
                  ))}
              </div>
            </>
          )}
        </>
      )}

      {maintenance.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-[11px] font-medium text-ink-faint">Ylläpito (kehonpainoliikkeet)</div>
          <div className="flex flex-wrap gap-1.5">
            {maintenance.map((e) => (
              <button
                key={e.exerciseId}
                onClick={() => onSelect(e.exerciseId)}
                className="rounded-full bg-sand-100 px-2.5 py-1.5 text-xs text-ink-muted"
              >
                {e.name} · {e.sessions} krt
              </button>
            ))}
          </div>
        </div>
      )}

      {insufficient.length > 0 && (
        <div className="mt-4">
          <button
            onClick={() => setShowInsufficient((v) => !v)}
            className="-ml-2 px-2 py-2 text-xs font-medium text-ink-muted hover:text-ink-soft"
          >
            {showInsufficient ? '▾' : '▸'} Liian vähän dataa ({insufficient.length})
          </button>
          {showInsufficient && (
            <>
              <p className="mt-1 text-[11px] text-ink-faint">
                Tarvitaan vähintään 2 kertaa, joiden välissä on viikko.
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {insufficient.map((e) => (
                  <button
                    key={e.exerciseId}
                    onClick={() => onSelect(e.exerciseId)}
                    className="rounded-full bg-sand-100 px-2.5 py-1.5 text-xs text-ink-muted"
                  >
                    {e.name} · {e.sessions} krt
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <p className="mt-4 text-[11px] leading-snug text-ink-faint">
        Kehonpainoliikkeet ovat ylläpitoa eivätkä vaikuta kokonaiskehitykseen. Painoliikkeissä paino ja toistot yhdistetään arvioiduksi maksimiksi (1RM), joten myös toistojen lisääminen
        samalla painolla on kehitystä. Kehitysvauhti on viimeisen 90 päivän trendi, jossa yksittäinen poikkeava
        treeni ei heilauta tulosta. Alle 3 kerran trendit ovat alustavia.
      </p>
    </div>
  );
}

function ProgressRow({ item, onSelect }: { item: ExerciseProgress; onSelect: (id: string) => void }) {
  const rate = item.ratePerMonth!;
  return (
    <button onClick={() => onSelect(item.exerciseId)} className="block w-full text-left">
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 truncate text-ink">{item.name}</span>
        <span className={`shrink-0 text-xs font-medium ${rateColor(rate)}`}>{formatRate(rate)}</span>
      </div>
      <DivergingBar rate={rate} />
      <div className="mt-0.5 text-[10px] text-ink-faint">
        {STATUS_LABEL[item.status]}
        {item.status === 'paused' && ` · ${item.daysSinceLast} pv sitten`}
        {` · ${item.sessions} krt`}
      </div>
    </button>
  );
}
