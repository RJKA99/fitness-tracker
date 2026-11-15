import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { getExercises } from '../api/exercises';
import { Layout } from '../components/Layout';
import { formatTarget } from '../utils/plan';
import type { Exercise, ExerciseMatch, ParsedPlan, PlanParseErrorItem } from '../types';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'push', label: 'Työntö' },
  { value: 'pull', label: 'Veto' },
  { value: 'legs', label: 'Jalat' },
  { value: 'core', label: 'Keskivartalo' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'bodyweight', label: 'Kehonpaino' },
  { value: 'other', label: 'Muu' },
];

const CREATE = '__create__';

// Same normalization as the server's normalizeExerciseName (utils/exerciseMatch.ts).
const normalize = (name: string) => name.trim().toLocaleLowerCase('fi').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');

interface ParseResult {
  plan: ParsedPlan | null;
  errors: PlanParseErrorItem[];
  matches: ExerciseMatch[];
}

// /ohjelma/tuo — paste a plan, see how every line was understood, resolve
// exercise names, activate (docs/workout-plans-spec.md §5).
export function PlanImportPage() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [result, setResult] = useState<ParseResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  // normalized name -> exercise id, or CREATE
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getExercises(setExercises);
  }, []);

  // Re-parse as the user edits, debounced.
  useEffect(() => {
    if (!text.trim()) {
      setResult(null);
      return;
    }
    setParsing(true);
    const handle = setTimeout(() => {
      apiFetch<ParseResult>('/plans/parse', { method: 'POST', body: JSON.stringify({ text }) })
        .then((res) => {
          setResult(res);
          // New names default to "create" with a guessed category; fuzzy
          // suggestions stay unselected until the user confirms one.
          setChoices((prev) => {
            const next = { ...prev };
            for (const m of res.matches) {
              const key = normalize(m.name);
              if (m.status === 'new' && next[key] === undefined) next[key] = CREATE;
            }
            return next;
          });
          setCategories((prev) => {
            const next = { ...prev };
            for (const m of res.matches) next[normalize(m.name)] ??= m.guessedCategory;
            return next;
          });
        })
        .catch(() => setResult(null))
        .finally(() => setParsing(false));
    }, 500);
    return () => clearTimeout(handle);
  }, [text]);

  const matchByName = useMemo(
    () => new Map((result?.matches ?? []).map((m) => [normalize(m.name), m])),
    [result]
  );
  const needsChoice = (result?.matches ?? []).filter((m) => !m.exerciseId);
  const unresolved = needsChoice.filter((m) => !choices[normalize(m.name)]);
  const createCount = needsChoice.filter((m) => choices[normalize(m.name)] === CREATE).length;
  const exerciseCount = result?.plan?.workouts.reduce((n, w) => n + w.exercises.length, 0) ?? 0;
  const canImport = !!result?.plan && result.errors.length === 0 && unresolved.length === 0 && !parsing;

  async function importPlan() {
    if (!canImport || importing) return;
    setImporting(true);
    setError(null);
    const mappings: Record<string, string | { create: string }> = {};
    for (const m of needsChoice) {
      const key = normalize(m.name);
      mappings[key] = choices[key] === CREATE ? { create: categories[key] ?? 'other' } : choices[key];
    }
    try {
      await apiFetch('/plans', { method: 'POST', body: JSON.stringify({ text, mappings }) });
      navigate('/ohjelma', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tuonti epäonnistui');
      setImporting(false);
    }
  }

  function statusMark(name: string) {
    const m = matchByName.get(normalize(name));
    if (!m || m.exerciseId) return <span className="text-forest">✓</span>;
    const choice = choices[normalize(name)];
    if (choice === CREATE) return <span className="text-terracotta">＋</span>;
    if (choice) return <span className="text-forest">✓</span>;
    return <span className="text-amber-600">?</span>;
  }

  return (
    <Layout>
      <h1 className="mb-1 flex items-center gap-2 text-xl font-bold text-ink">
        <span>📥</span> Tuo ohjelma
      </h1>
      <p className="mb-3 text-sm text-ink-muted">
        Liitä AI:n kirjoittama ohjelma. Esikatselu päivittyy kirjoittaessa.{' '}
        <Link to="/ohje#muoto" className="text-terracotta">
          Muoto-ohje
        </Link>
      </p>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={'# Kevät 2027\nKesto: 8 viikkoa\n\n## Jalkatreeni 1\n* Hack squat: 3 × 8–10 @ 80 kg\n- Portaat: 30 min'}
        rows={10}
        spellCheck={false}
        className="w-full rounded-xl border border-sand-200 bg-white/60 p-3 font-mono text-xs leading-relaxed text-ink placeholder-ink-faint outline-none focus:border-terracotta/60"
      />
      {parsing && <p className="mt-1 text-xs text-ink-faint">Tarkistetaan...</p>}

      {result && result.errors.length > 0 && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
          <div className="mb-1 text-sm font-medium text-red-700">Korjaa nämä rivit:</div>
          <ul className="space-y-0.5 text-sm text-red-700">
            {result.errors.map((e, i) => (
              <li key={i}>{e.message}</li>
            ))}
          </ul>
        </div>
      )}

      {needsChoice.length > 0 && (
        <div className="mt-4 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="mb-1 font-medium text-ink">Liikkeet, joita ei löytynyt suoraan</div>
          <p className="mb-3 text-xs text-ink-muted">
            Valitse vastaava liike listastasi tai luo uusi. Valinta muistetaan seuraavaa kertaa varten.
          </p>
          <div className="space-y-3">
            {needsChoice.map((m) => {
              const key = normalize(m.name);
              const choice = choices[key] ?? '';
              return (
                <div key={key}>
                  <div className="mb-1 text-sm font-medium text-ink">"{m.name}"</div>
                  <select
                    value={choice}
                    onChange={(e) => setChoices((prev) => ({ ...prev, [key]: e.target.value }))}
                    className={`w-full rounded-lg border bg-sand-50 px-2 py-2 text-sm text-ink outline-none ${
                      choice ? 'border-sand-200' : 'border-amber-400'
                    }`}
                  >
                    <option value="">Valitse…</option>
                    {m.suggestions.map((s) => (
                      <option key={s.exerciseId} value={s.exerciseId}>
                        ≈ {s.name}
                      </option>
                    ))}
                    <option value={CREATE}>＋ Luo uusi liike "{m.name}"</option>
                    <optgroup label="Kaikki liikkeet">
                      {exercises.map((ex) => (
                        <option key={ex._id} value={ex._id}>
                          {ex.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  {choice === CREATE && (
                    <select
                      value={categories[key] ?? 'other'}
                      onChange={(e) => setCategories((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-sm text-ink outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          Kategoria: {c.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {result?.plan && (
        <div className="mt-4 rounded-2xl border border-sand-200 bg-sand-50 p-4">
          <div className="text-lg font-semibold text-ink">{result.plan.name}</div>
          <div className="mb-2 text-sm text-ink-muted">
            {result.plan.durationWeeks ? `${result.plan.durationWeeks} viikkoa` : 'Ei kestoa'}
            {result.plan.pace ? ` · ${result.plan.pace.min}–${result.plan.pace.max} treeniä / vko` : ''}
          </div>
          {result.plan.workouts.map((w, wi) => (
            <div key={wi} className="mt-3">
              <div className="text-sm font-semibold text-ink">{w.name}</div>
              <ul className="mt-1 space-y-0.5">
                {w.exercises.map((e, i) => (
                  <li key={i} className={`flex justify-between gap-2 text-sm ${e.core ? 'text-ink' : 'text-ink-muted'}`}>
                    <span className="min-w-0">
                      {statusMark(e.name)} {e.core ? '' : '(valinnainen) '}
                      {e.name}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatTarget(e)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {result?.plan && (
        <div className="mt-4">
          <p className="mb-2 text-sm text-ink-muted">
            {result.plan.workouts.length} treeniä, {exerciseCount} liikettä
            {createCount > 0 && `, ${createCount} uutta liikettä luodaan`}
            {unresolved.length > 0 && ` · valitse vielä ${unresolved.length} liike${unresolved.length === 1 ? '' : 'ttä'}`}
          </p>
          {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
          <button
            onClick={importPlan}
            disabled={!canImport || importing}
            className="w-full rounded-xl bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
          >
            {importing ? '...' : 'Ota käyttöön'}
          </button>
          <p className="mt-1 text-center text-[11px] text-ink-faint">Mahdollinen nykyinen ohjelma siirtyy arkistoon.</p>
        </div>
      )}
    </Layout>
  );
}
