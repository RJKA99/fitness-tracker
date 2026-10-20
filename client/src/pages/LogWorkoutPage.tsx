import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { todayIso } from '../utils/dates';
import type { Exercise, WorkoutEntry } from '../types';

export function LogWorkoutPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [entries, setEntries] = useState<WorkoutEntry[]>([]);
  const [selectedExerciseId, setSelectedExerciseId] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<{ exercises: Exercise[] }>('/exercises').then((res) => {
      setExercises(res.exercises);
      if (res.exercises[0]) setSelectedExerciseId(res.exercises[0]._id);
    });
  }, []);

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

  async function saveWorkout() {
    if (entries.length === 0) return;
    await apiFetch('/workouts', {
      method: 'POST',
      body: JSON.stringify({ date: todayIso(), entries }),
    });
    setEntries([]);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <Layout>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Kirjaa treeni</h1>

      <div className="mb-4 flex gap-2">
        <select
          value={selectedExerciseId}
          onChange={(e) => setSelectedExerciseId(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
        >
          {exercises.map((ex) => (
            <option key={ex._id} value={ex._id}>
              {ex.name}
            </option>
          ))}
        </select>
        <button onClick={addEntry} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">
          Lisää liike
        </button>
      </div>

      <div className="space-y-4">
        {entries.map((entry, entryIdx) => (
          <div key={entryIdx} className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-medium">{exerciseName(entry.exerciseId)}</span>
              <button onClick={() => removeEntry(entryIdx)} className="text-sm text-red-500">
                Poista
              </button>
            </div>
            <div className="space-y-2">
              {entry.sets.map((set, setIdx) => (
                <div key={setIdx} className="flex items-center gap-2">
                  <span className="w-5 text-sm text-slate-400">{setIdx + 1}.</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder="kg"
                    value={set.weightKg || ''}
                    onChange={(e) => updateSet(entryIdx, setIdx, 'weightKg', Number(e.target.value))}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-center"
                  />
                  <span className="text-slate-400">×</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="toistot"
                    value={set.reps || ''}
                    onChange={(e) => updateSet(entryIdx, setIdx, 'reps', Number(e.target.value))}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-center"
                  />
                </div>
              ))}
            </div>
            <button onClick={() => addSet(entryIdx)} className="mt-2 text-sm text-emerald-600">
              + Lisää sarja
            </button>
          </div>
        ))}
      </div>

      {entries.length > 0 && (
        <button
          onClick={saveWorkout}
          className="mt-4 w-full rounded-lg bg-emerald-600 py-2.5 font-medium text-white"
        >
          Tallenna treeni
        </button>
      )}
      {saved && <p className="mt-2 text-center text-sm text-emerald-600">Tallennettu!</p>}
    </Layout>
  );
}
