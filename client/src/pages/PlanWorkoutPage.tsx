import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { Layout } from '../components/Layout';
import { todayIso } from '../utils/dates';
import type { Exercise, WorkoutTemplate } from '../types';

const CATEGORIES: { value: string; label: string }[] = [
  { value: 'push', label: 'Työntö' },
  { value: 'pull', label: 'Veto' },
  { value: 'legs', label: 'Jalat' },
  { value: 'core', label: 'Keskivartalo' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'bodyweight', label: 'Kehonpaino' },
  { value: 'other', label: 'Muu' },
];

const inputClass =
  'w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white placeholder-slate-500 outline-none focus:border-emerald-500/60';

export function PlanWorkoutPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);

  const [name, setName] = useState('');
  const [date, setDate] = useState(todayIso());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickExerciseId, setPickExerciseId] = useState('');

  const [showNewExercise, setShowNewExercise] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseCategory, setNewExerciseCategory] = useState('other');
  const [creatingExercise, setCreatingExercise] = useState(false);

  const [showManage, setShowManage] = useState(false);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [showAiSuggest, setShowAiSuggest] = useState(false);
  const [aiGoal, setAiGoal] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [aiRationale, setAiRationale] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  function loadExercises() {
    apiFetch<{ exercises: Exercise[] }>('/exercises').then((res) => {
      setExercises(res.exercises);
      setPickExerciseId((prev) => prev || res.exercises[0]?._id || '');
    });
  }

  function loadTemplates() {
    apiFetch<{ templates: WorkoutTemplate[] }>('/workout-templates').then((res) => setTemplates(res.templates));
  }

  useEffect(() => {
    loadExercises();
    loadTemplates();
  }, []);

  function exerciseName(id: string) {
    return exercises.find((e) => e._id === id)?.name ?? '';
  }

  function addSelected() {
    if (!pickExerciseId || selectedIds.includes(pickExerciseId)) return;
    setSelectedIds((prev) => [...prev, pickExerciseId]);
  }

  function removeSelected(id: string) {
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  }

  async function createExercise() {
    if (!newExerciseName.trim() || creatingExercise) return;
    setCreatingExercise(true);
    try {
      const res = await apiFetch<{ exercise: Exercise }>('/exercises', {
        method: 'POST',
        body: JSON.stringify({ name: newExerciseName.trim(), category: newExerciseCategory }),
      });
      setExercises((prev) => [...prev, res.exercise].sort((a, b) => a.name.localeCompare(b.name)));
      setPickExerciseId(res.exercise._id);
      setSelectedIds((prev) => [...prev, res.exercise._id]);
      setNewExerciseName('');
      setShowNewExercise(false);
    } finally {
      setCreatingExercise(false);
    }
  }

  async function deleteExercise(id: string) {
    await apiFetch(`/exercises/${id}`, { method: 'DELETE' });
    setExercises((prev) => prev.filter((e) => e._id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  }

  function applyTemplate(template: WorkoutTemplate) {
    setName(template.name);
    setSelectedIds(template.exerciseIds);
  }

  async function suggestWorkout() {
    if (suggesting) return;
    setSuggesting(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ exerciseIds: string[]; rationale: string }>('/ai/suggest-workout', {
        method: 'POST',
        body: JSON.stringify({ goal: aiGoal.trim() || undefined }),
      });
      setSelectedIds(res.exerciseIds);
      setAiRationale(res.rationale);
    } catch (err) {
      setAiError(err instanceof ApiError ? err.message : 'Ehdotus epäonnistui');
    } finally {
      setSuggesting(false);
    }
  }

  async function save() {
    if (!name.trim() || selectedIds.length === 0) return;
    setSaving(true);
    try {
      await apiFetch('/workouts', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          date,
          status: 'planned',
          entries: selectedIds.map((exerciseId) => ({ exerciseId, sets: [] })),
        }),
      });
      if (saveAsTemplate) {
        await apiFetch('/workout-templates', {
          method: 'POST',
          body: JSON.stringify({ name: name.trim(), exerciseIds: selectedIds }),
        });
        loadTemplates();
      }
      setName('');
      setDate(todayIso());
      setSelectedIds([]);
      setSaveAsTemplate(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-white">
        <span>🏋️</span> Suunnittele treeni
      </h1>

      {!showAiSuggest ? (
        <button
          onClick={() => setShowAiSuggest(true)}
          className="mb-4 w-full rounded-xl border border-emerald-500/40 bg-white/5 py-2.5 text-sm font-medium text-emerald-400 transition hover:border-emerald-500/70"
        >
          ✨ Ehdota treeni
        </button>
      ) : (
        <div className="mb-4 rounded-2xl border border-emerald-500/40 bg-white/5 p-3">
          <input
            type="text"
            placeholder="Tavoite (valinnainen), esim. ylävartalo"
            value={aiGoal}
            onChange={(e) => setAiGoal(e.target.value)}
            className={`mb-2 ${inputClass}`}
          />
          <div className="flex gap-2">
            <button
              onClick={() => setShowAiSuggest(false)}
              className="flex-1 rounded-lg border border-white/10 py-2 text-sm text-slate-300"
            >
              Peruuta
            </button>
            <button
              onClick={suggestWorkout}
              disabled={suggesting}
              className="flex-1 rounded-lg bg-emerald-500 py-2 text-sm font-medium text-slate-950 disabled:opacity-50"
            >
              {suggesting ? 'Ehdotetaan...' : 'Ehdota'}
            </button>
          </div>
          {aiError && <p className="mt-2 text-sm text-red-400">{aiError}</p>}
          {aiRationale && <p className="mt-2 text-sm text-slate-300">{aiRationale}</p>}
        </div>
      )}

      {templates.length > 0 && (
        <>
          <h2 className="mb-1.5 text-sm font-medium text-slate-300">⭐ Pikavalinnat</h2>
          <div className="mb-4 flex flex-wrap gap-2">
            {templates.map((t) => (
              <button
                key={t._id}
                onClick={() => applyTemplate(t)}
                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white transition hover:border-white/20"
              >
                {t.name}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2">
        <input
          type="text"
          placeholder="Treenin nimi"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
        />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </div>

      <div className="mb-3 flex gap-2">
        <select
          value={pickExerciseId}
          onChange={(e) => setPickExerciseId(e.target.value)}
          className="min-w-0 flex-1 truncate rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-white outline-none focus:border-emerald-500/60"
        >
          {exercises.map((ex) => (
            <option key={ex._id} value={ex._id} className="bg-slate-900">
              {ex.name}
            </option>
          ))}
        </select>
        <button
          onClick={addSelected}
          className="shrink-0 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/15"
        >
          Lisää liike
        </button>
      </div>

      <div className="mb-3 flex gap-4 text-xs">
        {!showNewExercise ? (
          <button onClick={() => setShowNewExercise(true)} className="text-emerald-400">
            + Uusi liike
          </button>
        ) : null}
        <button onClick={() => setShowManage((v) => !v)} className="text-emerald-400">
          {showManage ? 'Piilota liikelista' : 'Muokkaa liikelistaa'}
        </button>
      </div>

      {showNewExercise && (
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
            disabled={creatingExercise}
            className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-medium text-slate-950 disabled:opacity-50"
          >
            {creatingExercise ? '...' : 'Lisää'}
          </button>
        </div>
      )}

      {showManage && (
        <div className="mb-4 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-white/5 p-2">
          {exercises.map((ex) => (
            <div key={ex._id} className="flex items-center justify-between px-1 py-1 text-sm">
              <span className="text-slate-200">{ex.name}</span>
              <button onClick={() => deleteExercise(ex._id)} className="text-red-400">
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mb-4 space-y-1.5">
        {selectedIds.map((id) => (
          <div
            key={id}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"
          >
            <span className="text-white">{exerciseName(id)}</span>
            <button onClick={() => removeSelected(id)} className="text-sm text-red-400">
              Poista
            </button>
          </div>
        ))}
        {selectedIds.length === 0 && <p className="text-sm text-slate-500">Ei vielä liikkeitä valittuna.</p>}
      </div>

      <label className="mb-3 flex items-center gap-2 text-sm text-slate-300">
        <input
          type="checkbox"
          checked={saveAsTemplate}
          onChange={(e) => setSaveAsTemplate(e.target.checked)}
          className="h-4 w-4 rounded border-white/10 bg-white/5"
        />
        Tallenna myös pikavalinnaksi
      </label>

      <button
        onClick={save}
        disabled={saving || !name.trim() || selectedIds.length === 0}
        className="w-full rounded-xl bg-emerald-500 py-2.5 font-medium text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
      >
        {saving ? '...' : 'Tallenna suunnitelma'}
      </button>
      {saved && <p className="mt-2 text-center text-sm text-emerald-400">Tallennettu!</p>}
    </Layout>
  );
}
