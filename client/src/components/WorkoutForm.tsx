import { useState } from 'react';
import { apiFetch } from '../api/client';
import type { Exercise, WorkoutEntry } from '../types';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'push', label: 'Työntö' },
  { value: 'pull', label: 'Veto' },
  { value: 'legs', label: 'Jalat' },
  { value: 'core', label: 'Keskivartalo' },
  { value: 'other', label: 'Muu' },
];

export function WorkoutForm({
  exercises,
  initialEntries,
  onExerciseCreated,
  onSave,
  saveLabel,
}: {
  exercises: Exercise[];
  initialEntries?: WorkoutEntry[];
  onExerciseCreated: (exercise: Exercise) => void;
  onSave: (entries: WorkoutEntry[]) => Promise<void>;
  saveLabel: string;
}) {
  const [entries, setEntries] = useState<WorkoutEntry[]>(
    () =>
      initialEntries?.map((entry) => ({
        ...entry,
        sets: entry.sets.length > 0 ? entry.sets : [{ weightKg: 0, reps: 0 }],
      })) ?? []
  );
  const [selectedExerciseId, setSelectedExerciseId] = useState(exercises[0]?._id ?? '');
  const [showNewExercise, setShowNewExercise] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseCategory, setNewExerciseCategory] = useState('other');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function addEntry() {
    if (!selectedExerciseId) return;
    setEntries((prev) => [...prev, { exerciseId: selectedExerciseId, sets: [{ weightKg: 0, reps: 0 }] }]);
  }

  function updateSet(entryIdx: number, setIdx: number, field: 'weightKg' | 'reps', value: number) {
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
      prev.map((entry, i) => (i !== entryIdx ? entry : { ...entry, sets: [...entry.sets, { weightKg: 0, reps: 0 }] }))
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
    setEntries((prev) => [...prev, { exerciseId: res.exercise._id, sets: [{ weightKg: 0, reps: 0 }] }]);
    setNewExerciseName('');
    setShowNewExercise(false);
  }

  async function save() {
    if (entries.length === 0) return;
    setSaving(true);
    try {
      await onSave(entries);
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
              {entry.sets.map((set, setIdx) => (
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
              ))}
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
    </div>
  );
}
