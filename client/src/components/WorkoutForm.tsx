import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/client';
import type { Exercise, WorkoutEntry, WorkoutSet } from '../types';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'push', label: 'Työntö' },
  { value: 'pull', label: 'Veto' },
  { value: 'legs', label: 'Jalat' },
  { value: 'core', label: 'Keskivartalo' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'other', label: 'Muu' },
];

export function WorkoutForm({
  exercises,
  initialEntries,
  onExerciseCreated,
  onSave,
  onAutosave,
  saveLabel,
}: {
  exercises: Exercise[];
  initialEntries?: WorkoutEntry[];
  onExerciseCreated: (exercise: Exercise) => void;
  onSave: (entries: WorkoutEntry[]) => Promise<void>;
  onAutosave?: (entries: WorkoutEntry[], opts?: { keepalive?: boolean }) => Promise<void> | void;
  saveLabel: string;
}) {
  // Cardio exercises log minutes/kcal instead of weight/reps — look up the
  // exercise's category to decide which fields a given entry's sets need.
  function isCardio(exerciseId: string): boolean {
    return exercises.find((e) => e._id === exerciseId)?.category === 'cardio';
  }

  function defaultSet(exerciseId: string): WorkoutSet {
    return isCardio(exerciseId) ? { minutes: 0, kcal: 0 } : { weightKg: 0, reps: 0 };
  }

  const [entries, setEntries] = useState<WorkoutEntry[]>(
    () =>
      initialEntries?.map((entry) => ({
        ...entry,
        sets: entry.sets.length > 0 ? entry.sets : [defaultSet(entry.exerciseId)],
      })) ?? []
  );
  const [selectedExerciseId, setSelectedExerciseId] = useState(exercises[0]?._id ?? '');
  const [showNewExercise, setShowNewExercise] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseCategory, setNewExerciseCategory] = useState('other');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [autosaved, setAutosaved] = useState(false);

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

  // Debounced autosave: persists progress (sets/reps) as the user fills in
  // the workout, so closing the app mid-session doesn't lose anything —
  // only the final "mark as done" step still needs an explicit tap.
  useEffect(() => {
    if (!onAutosave) return;
    if (skipNextAutosave.current) {
      skipNextAutosave.current = false;
      return;
    }
    if (JSON.stringify(entries) === initialEntriesJson.current) return;
    const handle = setTimeout(() => {
      Promise.resolve(onAutosave(entriesRef.current)).then(() => {
        setAutosaved(true);
        setTimeout(() => setAutosaved(false), 1500);
      });
    }, 1200);
    return () => clearTimeout(handle);
  }, [entries, onAutosave]);

  // Flush immediately (no debounce wait) if the app is backgrounded or
  // closed — `keepalive` lets the request survive the page going away.
  useEffect(() => {
    if (!onAutosave) return;
    const autosave = onAutosave;
    function flush() {
      if (document.visibilityState === 'hidden') {
        autosave(entriesRef.current, { keepalive: true });
      }
    }
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
    };
  }, [onAutosave]);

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

  function addSet(entryIdx: number) {
    setEntries((prev) =>
      prev.map((entry, i) =>
        i !== entryIdx ? entry : { ...entry, sets: [...entry.sets, defaultSet(entry.exerciseId)] }
      )
    );
  }

  function removeEntry(entryIdx: number) {
    setEntries((prev) => prev.filter((_, i) => i !== entryIdx));
  }

  function exerciseName(id: string) {
    return exercises.find((e) => e._id === id)?.name ?? '';
  }

  async function createExercise() {
    if (!newExerciseName.trim()) return;
    const res = await apiFetch<{ exercise: Exercise }>('/exercises', {
      method: 'POST',
      body: JSON.stringify({ name: newExerciseName.trim(), category: newExerciseCategory }),
    });
    onExerciseCreated(res.exercise);
    setSelectedExerciseId(res.exercise._id);
    setEntries((prev) => [
      ...prev,
      { exerciseId: res.exercise._id, sets: [res.exercise.category === 'cardio' ? { minutes: 0, kcal: 0 } : { weightKg: 0, reps: 0 }] },
    ]);
    setNewExerciseName('');
    setShowNewExercise(false);
  }

  async function save() {
    if (entries.length === 0) return;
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

  return (
    <div>
      <div className="mb-3 flex gap-2">
        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          className="min-w-0 flex-1 truncate rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-emerald-500/60"
        >
          {exercises.map((ex) => (
            <option key={ex._id} value={ex._id} className="bg-slate-900">
              {ex.name}
            </option>
          ))}
        </select>
        <button
          onClick={addEntry}
          className="shrink-0 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/15"
        >
          Lisää liike
        </button>
      </div>

      {!showNewExercise ? (
        <button
          onClick={() => setShowNewExercise(true)}
          className="mb-4 text-sm text-emerald-400 transition hover:text-emerald-300"
        >
          + Uusi liike
        </button>
      ) : (
        <div className="mb-4 flex gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5">
          <input
            type="text"
            placeholder="Liikkeen nimi"
            value={newExerciseName}
            onChange={(e) => setNewExerciseName(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500/60"
          />
          <select
            value={newExerciseCategory}
            onChange={(e) => setNewExerciseCategory(e.target.value)}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-sm text-white outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value} className="bg-slate-900">
                {c.label}
              </option>
            ))}
          </select>
          <button
            onClick={createExercise}
            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-slate-950"
          >
            Lisää
          </button>
        </div>
      )}

      <div className="space-y-3">
        {entries.map((entry, entryIdx) => (
          <div key={entryIdx} className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-medium text-white">{exerciseName(entry.exerciseId)}</span>
              <button onClick={() => removeEntry(entryIdx)} className="text-sm text-red-400">
                Poista
              </button>
            </div>
            <div className="space-y-2">
              {entry.sets.map((set, setIdx) =>
                isCardio(entry.exerciseId) ? (
                  <div key={setIdx} className="flex items-center gap-2">
                    <span className="w-5 text-sm text-slate-500">{setIdx + 1}.</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="min"
                      value={set.minutes || ''}
                      onChange={(e) => updateSet(entryIdx, setIdx, 'minutes', Number(e.target.value))}
                      className="w-20 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center text-white outline-none focus:border-emerald-500/60"
                    />
                    <span className="text-xs text-slate-500">min</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="kcal"
                      value={set.kcal || ''}
                      onChange={(e) => updateSet(entryIdx, setIdx, 'kcal', Number(e.target.value))}
                      className="w-20 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center text-white outline-none focus:border-emerald-500/60"
                    />
                    <span className="text-xs text-slate-500">kcal</span>
                  </div>
                ) : (
                  <div key={setIdx} className="flex items-center gap-2">
                    <span className="w-5 text-sm text-slate-500">{setIdx + 1}.</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="kg"
                      value={set.weightKg || ''}
                      onChange={(e) => updateSet(entryIdx, setIdx, 'weightKg', Number(e.target.value))}
                      className="w-20 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center text-white outline-none focus:border-emerald-500/60"
                    />
                    <span className="text-slate-500">×</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      placeholder="toistot"
                      value={set.reps || ''}
                      onChange={(e) => updateSet(entryIdx, setIdx, 'reps', Number(e.target.value))}
                      className="w-20 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center text-white outline-none focus:border-emerald-500/60"
                    />
                  </div>
                )
              )}
            </div>
            <button onClick={() => addSet(entryIdx)} className="mt-2 text-sm text-emerald-400">
              + Lisää sarja
            </button>
          </div>
        ))}
      </div>

      {entries.length > 0 && (
        <button
          onClick={save}
          disabled={saving}
          className="mt-4 w-full rounded-xl bg-emerald-500 py-2.5 font-medium text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? '...' : saveLabel}
        </button>
      )}
      {saved && <p className="mt-2 text-center text-sm text-emerald-400">Tallennettu!</p>}
      {!saved && autosaved && <p className="mt-2 text-center text-xs text-slate-500">Tallennettu automaattisesti</p>}
    </div>
  );
}
