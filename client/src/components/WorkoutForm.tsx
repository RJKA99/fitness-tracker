import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/client';
import { DecimalInput } from './DecimalInput';
import { formatTarget } from '../utils/plan';
import type { Exercise, WorkoutEntry, WorkoutSet } from '../types';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'push', label: 'Työntö' },
  { value: 'pull', label: 'Veto' },
  { value: 'legs', label: 'Jalat' },
  { value: 'core', label: 'Keskivartalo' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'bodyweight', label: 'Kehonpaino' },
  { value: 'other', label: 'Muu' },
];

type SetKind = 'strength' | 'cardio' | 'bodyweight';

export function WorkoutForm({
  exercises,
  initialEntries,
  onExerciseCreated,
  onSave,
  onAutosave,
  saveLabel,
  disabled,
  requireSets,
  lastResults,
}: {
  exercises: Exercise[];
  initialEntries?: WorkoutEntry[];
  onExerciseCreated: (exercise: Exercise) => void;
  onSave: (entries: WorkoutEntry[]) => Promise<void>;
  onAutosave?: (entries: WorkoutEntry[], opts?: { keepalive?: boolean }) => Promise<void> | void;
  saveLabel: string;
  // Renders the form but blocks every input — used while showing a cached
  // workout that may be stale, until the fresh copy replaces it.
  disabled?: boolean;
  // Saving marks the workout done: refuse when no set has any data, so an
  // empty workout can't land in the history and streaks.
  requireSets?: boolean;
  // Most recent done sets per exercise id, shown as "Viimeksi …".
  lastResults?: Record<string, { sets: WorkoutSet[] }>;
}) {
  // Cardio exercises log minutes/kcal and bodyweight exercises log reps
  // only (no weight) — look up the exercise's category to decide which
  // fields a given entry's sets need.
  function setKind(exerciseId: string): SetKind {
    const category = exercises.find((e) => e._id === exerciseId)?.category;
    if (category === 'cardio') return 'cardio';
    if (category === 'bodyweight') return 'bodyweight';
    return 'strength';
  }

  function defaultSet(exerciseId: string): WorkoutSet {
    const kind = setKind(exerciseId);
    if (kind === 'cardio') return { minutes: 0, kcal: 0 };
    if (kind === 'bodyweight') return { reps: 0 };
    return { weightKg: 0, reps: 0 };
  }

  const [entries, setEntries] = useState<WorkoutEntry[]>(
    () =>
      initialEntries?.map((entry) => ({
        ...entry,
        // A plan workout starts with one empty row per target set.
        sets:
          entry.sets.length > 0
            ? entry.sets
            : Array.from({ length: entry.target && entry.target.minutes === undefined ? entry.target.sets : 1 }, () =>
                defaultSet(entry.exerciseId)
              ),
      })) ?? []
  );
  const optionalCount = entries.filter((e) => e.optional).length;
  // Optional plan exercises start collapsed, unless one already has data.
  const [showOptional, setShowOptional] = useState(() =>
    entries.some((e) => e.optional && e.sets.some((s) => s.weightKg || s.reps || s.minutes || s.kcal))
  );
  const [selectedExerciseId, setSelectedExerciseId] = useState(exercises[0]?._id ?? '');
  const [showNewExercise, setShowNewExercise] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseCategory, setNewExerciseCategory] = useState('other');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [autosaved, setAutosaved] = useState(false);
  const [autosaveFailed, setAutosaveFailed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [creatingExercise, setCreatingExercise] = useState(false);

  // Keep the latest entries reachable from the visibility/pagehide handlers
  // below without re-subscribing them on every keystroke.
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  // The entries this form started with — a ref initializer only ever runs
  // once per component instance, so (unlike a plain "isFirstRender" flag)
  // this stays correct even under React StrictMode's double-invoked
  // effects in dev, which would otherwise fire a premature autosave on
  // mount before the user has touched anything.
  const initialEntriesJson = useRef(JSON.stringify(entries));
  // Suppresses the autosave effect's reaction to save()'s own setEntries([])
  // — otherwise the debounced autosave would fire moments later and
  // overwrite the just-finished workout's entries with an empty array.
  const skipNextAutosave = useRef(false);
  // Lets the unmount-flush effect below call the latest onAutosave without
  // depending on it — onAutosave is a fresh closure every parent render
  // (StartWorkoutPage doesn't memoize it), so depending on it directly
  // would make the cleanup re-run (and flush) on unrelated re-renders
  // instead of only on actual unmount.
  const onAutosaveRef = useRef(onAutosave);
  onAutosaveRef.current = onAutosave;
  // What the server is known to hold. Autosaves only send when the entries
  // differ from this, so backgrounding a stale, untouched form (e.g. an iOS
  // PWA resumed hours later) can't overwrite newer data with old state, and
  // a failed save leaves it unchanged so the next flush retries.
  const lastSavedJson = useRef(initialEntriesJson.current);

  function autosaveNow(keepalive?: boolean) {
    const autosave = onAutosaveRef.current;
    if (!autosave) return;
    const json = JSON.stringify(entriesRef.current);
    if (json === lastSavedJson.current) return;
    Promise.resolve(autosave(entriesRef.current, keepalive ? { keepalive: true } : undefined))
      .then(() => {
        lastSavedJson.current = json;
        setAutosaveFailed(false);
        setAutosaved(true);
        setTimeout(() => setAutosaved(false), 1500);
      })
      .catch(() => setAutosaveFailed(true));
  }

  // Debounced autosave: persists progress (sets/reps) as the user fills in
  // the workout, so closing the app mid-session doesn't lose anything —
  // only the final "mark as done" step still needs an explicit tap.
  useEffect(() => {
    if (!onAutosave) return;
    if (skipNextAutosave.current) {
      skipNextAutosave.current = false;
      return;
    }
    if (JSON.stringify(entries) === lastSavedJson.current) return;
    const handle = setTimeout(() => autosaveNow(), 1200);
    return () => clearTimeout(handle);
  }, [entries, onAutosave]);

  // Flush immediately (no debounce wait) if the app is backgrounded or
  // closed — `keepalive` lets the request survive the page going away.
  useEffect(() => {
    if (!onAutosave) return;
    function flush() {
      if (document.visibilityState === 'hidden') autosaveNow(true);
    }
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, [onAutosave]);

  // Flush on unmount too — switching pages via a React Router link (as
  // opposed to backgrounding/closing the tab) unmounts this component
  // without ever firing visibilitychange/pagehide, so without this the
  // debounced autosave effect's own cleanup (which cancels its pending
  // timeout on every unmount) would silently drop the last ~1.2s of edits.
  useEffect(() => {
    return () => {
      if (skipNextAutosave.current) return;
      autosaveNow(true);
    };
  }, []);

  function addEntry() {
    if (!selectedExerciseId) return;
    setEntries((prev) => [...prev, { exerciseId: selectedExerciseId, sets: [defaultSet(selectedExerciseId)] }]);
  }

  function updateSet(entryIdx: number, setIdx: number, field: keyof WorkoutSet, value: number) {
    setEntries((prev) =>
      prev.map((entry, i) =>
        i !== entryIdx
          ? entry
          : { ...entry, sets: entry.sets.map((s, j) => (j === setIdx ? { ...s, [field]: value } : s)) }
      )
    );
  }

  function repsPlaceholder(entry: WorkoutEntry) {
    const t = entry.target;
    if (!t?.repsMin) return 'toistot';
    return t.repsMax && t.repsMax !== t.repsMin ? `${t.repsMin}–${t.repsMax}` : String(t.repsMin);
  }

  // "＝": fills a set with the target (top of the rep range), so a set done
  // exactly as planned is one tap — only what differed needs typing.
  function fillTarget(entryIdx: number, setIdx: number) {
    const t = entries[entryIdx].target;
    if (!t) return;
    const kind = setKind(entries[entryIdx].exerciseId);
    const filled: WorkoutSet =
      kind === 'cardio'
        ? { minutes: t.minutes ?? 0, kcal: entries[entryIdx].sets[setIdx].kcal ?? 0 }
        : kind === 'bodyweight' || t.weightKg === undefined
          ? { ...entries[entryIdx].sets[setIdx], reps: t.repsMax ?? t.repsMin ?? 0 }
          : { weightKg: t.weightKg, reps: t.repsMax ?? t.repsMin ?? 0 };
    setEntries((prev) =>
      prev.map((entry, i) =>
        i !== entryIdx ? entry : { ...entry, sets: entry.sets.map((s, j) => (j === setIdx ? filled : s)) }
      )
    );
  }

  function fillButton(entry: WorkoutEntry, entryIdx: number, setIdx: number) {
    if (!entry.target) return null;
    return (
      <button
        type="button"
        onClick={() => fillTarget(entryIdx, setIdx)}
        aria-label="Täytä tavoite"
        className="ml-auto shrink-0 rounded-lg px-3 py-2 text-sm text-forest-700 hover:bg-forest-100"
      >
        ＝
      </button>
    );
  }

  function formatSets(sets: WorkoutSet[]) {
    return sets
      .map((s) =>
        s.minutes || s.kcal
          ? `${s.minutes ?? 0} min`
          : s.weightKg
            ? `${String(s.weightKg).replace('.', ',')} × ${s.reps ?? 0}`
            : `${s.reps ?? 0}`
      )
      .join(', ');
  }

  function addSet(entryIdx: number) {
    setEntries((prev) =>
      prev.map((entry, i) =>
        i !== entryIdx ? entry : { ...entry, sets: [...entry.sets, defaultSet(entry.exerciseId)] }
      )
    );
  }

  function removeEntry(entryIdx: number) {
    // One tap on "Poista" would otherwise throw away every logged set of
    // the exercise (and autosave makes that permanent within a second).
    const entry = entries[entryIdx];
    const hasData = entry.sets.some((s) => s.weightKg || s.reps || s.minutes || s.kcal);
    if (hasData && !window.confirm(`Poistetaanko ${exerciseName(entry.exerciseId)} ja sen sarjat?`)) return;
    setEntries((prev) => prev.filter((_, i) => i !== entryIdx));
  }

  function exerciseName(id: string) {
    return exercises.find((e) => e._id === id)?.name ?? '';
  }

  async function createExercise() {
    if (!newExerciseName.trim() || creatingExercise) return;
    setCreatingExercise(true);
    try {
      const res = await apiFetch<{ exercise: Exercise }>('/exercises', {
        method: 'POST',
        body: JSON.stringify({ name: newExerciseName.trim(), category: newExerciseCategory }),
      });
      // The server returns the existing exercise for a duplicate name.
      if (!exercises.some((e) => e._id === res.exercise._id)) onExerciseCreated(res.exercise);
      setSelectedExerciseId(res.exercise._id);
      setEntries((prev) => [...prev, { exerciseId: res.exercise._id, sets: [defaultSetForCategory(res.exercise.category)] }]);
      setNewExerciseName('');
      setShowNewExercise(false);
    } finally {
      setCreatingExercise(false);
    }
  }

  function defaultSetForCategory(category: string): WorkoutSet {
    if (category === 'cardio') return { minutes: 0, kcal: 0 };
    if (category === 'bodyweight') return { reps: 0 };
    return { weightKg: 0, reps: 0 };
  }

  async function save() {
    if (entries.length === 0) return;
    const hasData = entries.some((e) => e.sets.some((s) => s.weightKg || s.reps || s.minutes || s.kcal));
    if (requireSets && !hasData) {
      setSaveError('Kirjaa vähintään yksi sarja ennen tallennusta.');
      return;
    }
    setSaveError(null);
    setSaving(true);
    try {
      await onSave(entries);
      skipNextAutosave.current = true;
      setEntries([]);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  function renderEntry(entry: WorkoutEntry, entryIdx: number) {
    const last = lastResults?.[entry.exerciseId];
    return (
      <div key={entryIdx} className="rounded-xl border border-sand-200 bg-sand-50 p-3">
        <div className="mb-2 flex items-start justify-between">
          <div className="min-w-0">
            <div className="truncate font-medium text-ink">{exerciseName(entry.exerciseId)}</div>
            {entry.target && <div className="text-xs text-forest-700">Tavoite {formatTarget(entry.target)}</div>}
            {last && <div className="text-xs text-ink-faint">Viimeksi {formatSets(last.sets)}</div>}
          </div>
          <button onClick={() => removeEntry(entryIdx)} className="-my-2 -mr-2 shrink-0 px-3 py-2 text-sm text-red-600">
            Poista
          </button>
        </div>
        <div className="space-y-2">
          {entry.sets.map((set, setIdx) => {
            const kind = setKind(entry.exerciseId);
            if (kind === 'cardio') {
              return (
                <div key={setIdx} className="flex items-center gap-2">
                  <span className="w-5 text-sm text-ink-faint">{setIdx + 1}.</span>
                  <DecimalInput
                    placeholder={entry.target?.minutes ? String(entry.target.minutes) : 'min'}
                    value={set.minutes}
                    onValueChange={(v) => updateSet(entryIdx, setIdx, 'minutes', v)}
                    className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-center text-ink outline-none focus:border-terracotta/60"
                  />
                  <span className="text-xs text-ink-faint">min</span>
                  <DecimalInput
                    placeholder="kcal"
                    value={set.kcal}
                    onValueChange={(v) => updateSet(entryIdx, setIdx, 'kcal', v)}
                    className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-center text-ink outline-none focus:border-terracotta/60"
                  />
                  <span className="text-xs text-ink-faint">kcal</span>
                  {fillButton(entry, entryIdx, setIdx)}
                </div>
              );
            }
            if (kind === 'bodyweight') {
              return (
                <div key={setIdx} className="flex items-center gap-2">
                  <span className="w-5 text-sm text-ink-faint">{setIdx + 1}.</span>
                  <DecimalInput
                    integer
                    placeholder={repsPlaceholder(entry)}
                    value={set.reps}
                    onValueChange={(v) => updateSet(entryIdx, setIdx, 'reps', v)}
                    className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-center text-ink outline-none focus:border-terracotta/60"
                  />
                  <span className="text-xs text-ink-faint">toistoa</span>
                  {fillButton(entry, entryIdx, setIdx)}
                </div>
              );
            }
            return (
              <div key={setIdx} className="flex items-center gap-2">
                <span className="w-5 text-sm text-ink-faint">{setIdx + 1}.</span>
                <DecimalInput
                  placeholder={entry.target?.weightKg !== undefined ? String(entry.target.weightKg).replace('.', ',') : 'kg'}
                  value={set.weightKg}
                  onValueChange={(v) => updateSet(entryIdx, setIdx, 'weightKg', v)}
                  className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-center text-ink outline-none focus:border-terracotta/60"
                />
                <span className="text-ink-faint">×</span>
                <DecimalInput
                  integer
                  placeholder={repsPlaceholder(entry)}
                  value={set.reps}
                  onValueChange={(v) => updateSet(entryIdx, setIdx, 'reps', v)}
                  className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-center text-ink outline-none focus:border-terracotta/60"
                />
                {fillButton(entry, entryIdx, setIdx)}
              </div>
            );
          })}
        </div>
        <button onClick={() => addSet(entryIdx)} className="-ml-2 mt-1 px-2 py-2 text-sm text-terracotta">
          + Lisää sarja
        </button>
      </div>
    );
  }

  return (
    // min-w-0: a fieldset's default min-width is its widest content (the
    // longest exercise name in the select), which pushed the buttons off
    // narrow phone screens.
    <fieldset disabled={disabled} className="min-w-0">
      <div className="mb-3 flex gap-2">
        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          className="min-w-0 flex-1 truncate rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-ink outline-none focus:border-terracotta/60"
        >
          {exercises.map((ex) => (
            <option key={ex._id} value={ex._id} className="bg-white">
              {ex.name}
            </option>
          ))}
        </select>
        <button
          onClick={addEntry}
          className="shrink-0 rounded-xl bg-sand-100 px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-sand-200"
        >
          Lisää liike
        </button>
      </div>

      {!showNewExercise ? (
        <button
          onClick={() => setShowNewExercise(true)}
          className="-ml-2 mb-2 px-2 py-2 text-sm text-terracotta transition hover:text-terracotta-300"
        >
          + Uusi liike
        </button>
      ) : (
        <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-sand-200 bg-sand-50 p-2.5">
          <input
            type="text"
            placeholder="Liikkeen nimi"
            value={newExerciseName}
            onChange={(e) => setNewExerciseName(e.target.value)}
            className="min-w-0 basis-full rounded-lg border border-sand-200 bg-sand-50 px-2.5 py-2 text-sm text-ink outline-none focus:border-terracotta/60"
          />
          <select
            value={newExerciseCategory}
            onChange={(e) => setNewExerciseCategory(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-sand-200 bg-sand-50 px-2 py-2 text-sm text-ink outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value} className="bg-white">
                {c.label}
              </option>
            ))}
          </select>
          <button
            onClick={createExercise}
            disabled={creatingExercise}
            className="shrink-0 rounded-lg bg-terracotta px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {creatingExercise ? '...' : 'Lisää'}
          </button>
        </div>
      )}

      <div className="space-y-3">
        {entries.map((entry, entryIdx) => (entry.optional ? null : renderEntry(entry, entryIdx)))}
      </div>

      {optionalCount > 0 && (
        <div className="mt-3">
          <button
            onClick={() => setShowOptional((v) => !v)}
            className="-ml-2 px-2 py-2 text-sm font-medium text-ink-muted"
          >
            {showOptional ? '▾' : '▸'} Valinnaiset ({optionalCount})
          </button>
          {showOptional && (
            <div className="mt-1 space-y-3">
              {entries.map((entry, entryIdx) => (entry.optional ? renderEntry(entry, entryIdx) : null))}
            </div>
          )}
        </div>
      )}

      {entries.length > 0 && (
        <button
          onClick={save}
          disabled={saving}
          className="mt-4 w-full rounded-xl bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
        >
          {saving ? '...' : saveLabel}
        </button>
      )}
      {saved && <p className="mt-2 text-center text-sm text-terracotta">Tallennettu!</p>}
      {saveError && <p className="mt-2 text-center text-sm text-red-600">{saveError}</p>}
      {autosaveFailed && (
        <p className="mt-2 text-center text-xs text-red-600">Automaattitallennus epäonnistui — yritetään uudelleen</p>
      )}
      {!saved && autosaved && <p className="mt-2 text-center text-xs text-ink-faint">Tallennettu automaattisesti</p>}
    </fieldset>
  );
}
