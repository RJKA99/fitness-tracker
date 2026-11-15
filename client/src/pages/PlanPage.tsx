import { useLayoutEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { cachedGet } from '../api/cache';
import { activePlanPath, fetchPlanExport, fetchPlanPrompt, startPlanWorkout, type ActivePlanResponse } from '../api/plans';
import { Layout } from '../components/Layout';
import { copyAsync, daysSinceLabel, formatTarget } from '../utils/plan';

const DAY_MS = 86_400_000;

// /ohjelma — the active workout plan (docs/workout-plans-spec.md §10).
export function PlanPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<ActivePlanResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    return cachedGet<ActivePlanResponse>(activePlanPath(), setData);
  }

  useLayoutEffect(() => {
    load();
  }, []);

  async function copy(kind: 'prompt' | 'export') {
    setMessage(null);
    setFallbackText(null);
    const textPromise = kind === 'prompt' ? fetchPlanPrompt() : fetchPlanExport(data!.plan!._id);
    const ok = await copyAsync(textPromise);
    if (ok) {
      setMessage(
        kind === 'prompt'
          ? 'Kopioitu! Liitä teksti AI-keskusteluun (Claude, ChatGPT) ja tuo vastaus tänne "Tuo ohjelma" -napista.'
          : 'Ohjelma kopioitu tekstinä.'
      );
    } else {
      // Clipboard refused — show the text so it can be selected by hand.
      setFallbackText(await textPromise.catch(() => null));
    }
  }

  async function start(key: string) {
    if (!data?.plan || startingKey) return;
    setStartingKey(key);
    setError(null);
    try {
      const workout = await startPlanWorkout(data.plan._id, key);
      navigate(`/treeni/${workout._id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Treenin aloitus epäonnistui');
      setStartingKey(null);
    }
  }

  async function endPlan() {
    if (!data?.plan) return;
    if (!window.confirm(`Lopetetaanko ohjelma "${data.plan.name}"? Se siirtyy arkistoon.`)) return;
    await apiFetch(`/plans/${data.plan._id}/archive`, { method: 'POST' });
    load();
  }

  const plan = data?.plan ?? null;
  const lastDone = new Map((data?.nextUp ?? []).map((n) => [n.key, n.daysSince]));
  const week = plan ? Math.floor((Date.now() - new Date(plan.startedAt).getTime()) / (7 * DAY_MS)) + 1 : 0;
  const ended = plan?.durationWeeks !== undefined && week > plan.durationWeeks;

  const copyButtons = (
    <div className="grid grid-cols-2 gap-2">
      <button
        onClick={() => copy('prompt')}
        className="rounded-xl border border-terracotta/40 bg-sand-50 py-2.5 text-sm font-medium text-terracotta"
      >
        📋 Kopioi AI:lle
      </button>
      <Link
        to="/ohjelma/tuo"
        className="rounded-xl bg-terracotta py-2.5 text-center text-sm font-medium text-white transition hover:bg-terracotta-400"
      >
        Tuo ohjelma
      </Link>
    </div>
  );

  return (
    <Layout>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-xl font-bold text-ink">
          <span>📋</span> Ohjelma
        </h1>
        <div className="-mr-2 flex items-center text-sm">
          <Link to="/ohje#aloitus" className="px-2 py-2 text-terracotta">
            Ohje
          </Link>
          <Link to="/treeni" className="px-2 py-2 text-terracotta">
            Yksittäinen treeni
          </Link>
        </div>
      </div>

      {data === null && <p className="text-sm text-ink-muted">Ladataan...</p>}

      {data !== null && !plan && (
        <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <p className="mb-3 text-sm text-ink-soft">
            Ei aktiivista ohjelmaa. Kopioi treenidatasi AI:lle, pyydä siltä ohjelma ja tuo vastaus tänne — sovellus
            ehdottaa sen jälkeen aina seuraavan treenin ja näyttää tavoitteet treenin aikana.
          </p>
          {copyButtons}
        </div>
      )}

      {plan && (
        <>
          <div className="mb-4 rounded-2xl border border-sand-200 bg-sand-50 p-4">
            <div className="text-lg font-semibold text-ink">{plan.name}</div>
            <div className="text-sm text-ink-muted">
              Viikko {week}
              {plan.durationWeeks ? ` / ${plan.durationWeeks}` : ''}
              {plan.pace ? ` · ${plan.pace.min}–${plan.pace.max} treeniä / vko` : ''}
            </div>
            {plan.notes.map((n) => (
              <p key={n.key + n.value} className="mt-1 text-sm text-ink-soft">
                <span className="text-ink-muted">{n.key}:</span> {n.value}
              </p>
            ))}
            {ended && (
              <p className="mt-2 rounded-lg bg-terracotta/10 px-3 py-2 text-sm text-terracotta">
                Ohjelman kesto on täynnä — luo seuraava kopioimalla data AI:lle.
              </p>
            )}
          </div>

          {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

          <div className="space-y-3">
            {plan.workouts.map((w) => (
              <div key={w.key} className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink">{w.name}</div>
                    <div className="text-xs text-ink-muted">{daysSinceLabel(lastDone.get(w.key) ?? null)}</div>
                  </div>
                  <button
                    onClick={() => start(w.key)}
                    disabled={startingKey !== null}
                    className="shrink-0 rounded-lg bg-forest px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {startingKey === w.key ? '...' : 'Aloita'}
                  </button>
                </div>
                {w.note && <p className="mb-2 text-xs text-ink-muted">{w.note}</p>}
                <ul className="space-y-1">
                  {w.exercises.map((e, i) => (
                    <li key={i} className={`flex justify-between gap-2 text-sm ${e.core ? 'text-ink' : 'text-ink-muted'}`}>
                      <span className="min-w-0">
                        {e.core ? '●' : '○'} {e.name}
                        {e.note && <span className="text-xs text-ink-faint"> ({e.note})</span>}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatTarget(e)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-ink-faint">● ydinliike · ○ valinnainen (voi jättää väliin kiireisenä päivänä)</p>

          <div className="mt-6 space-y-2">
            {copyButtons}
            <div className="flex justify-between">
              <button onClick={() => copy('export')} className="-ml-2 px-2 py-2 text-sm text-terracotta">
                Vie tekstinä
              </button>
              <button onClick={endPlan} className="-mr-2 px-2 py-2 text-sm text-red-600">
                Lopeta ohjelma
              </button>
            </div>
          </div>
        </>
      )}

      {message && <p className="mt-3 rounded-lg bg-forest-100 px-3 py-2 text-sm text-forest-700">{message}</p>}
      {fallbackText && (
        <div className="mt-3">
          <p className="mb-1 text-xs text-ink-muted">Kopiointi ei onnistunut automaattisesti — valitse teksti ja kopioi:</p>
          <textarea
            readOnly
            value={fallbackText}
            rows={8}
            onFocus={(e) => e.target.select()}
            className="w-full rounded-lg border border-sand-200 bg-white/60 p-2 font-mono text-xs text-ink"
          />
        </div>
      )}
    </Layout>
  );
}
