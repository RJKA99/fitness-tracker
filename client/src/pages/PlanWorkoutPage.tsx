import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { getExercises } from '../api/exercises';
import { getActiveWorkout } from '../utils/activeWorkout';
import { cachedGet } from '../api/cache';
import { activePlanPath, type ActivePlanResponse } from '../api/plans';
import { aiContextNote } from '../utils/aiContextNote';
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
  'w-full rounded-lg border border-sand-200 bg-sand-50 px-3 py-2 text-ink placeholder-ink-faint outline-none focus:border-terracotta/60';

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
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);
  const [planName, setPlanName] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  function loadExercises() {
    getExercises((exercises) => {
      setExercises(exercises);
      setPickExerciseId((prev) => prev || exercises[0]?._id || '');
    });
  }

  function loadTemplates() {
    apiFetch<{ templates: WorkoutTemplate[] }>('/workout-templates').then((res) => setTemplates(res.templates));
  }

  useEffect(() => {
    cachedGet<ActivePlanResponse>(activePlanPath(), (res) => setPlanName(res.plan?.name ?? null));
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
      setExercises((prev) =>
        prev.some((e) => e._id === res.exercise._id)
          ? prev
          : [...prev, res.exercise].sort((a, b) => a.name.localeCompare(b.name))
      );
      setSelectedIds((prev) => prev.filter((x) => x !== res.exercise._id));
      setPickExerciseId(res.exercise._id);
      setSelectedIds((prev) => [...prev, res.exercise._id]);
      setNewExerciseName('');
      setShowNewExercise(false);
    } finally {
      setCreatingExercise(false);
    }
  }

  async function deleteExercise(id: string) {
    setManageError(null);
    try {
      await apiFetch(`/exercises/${id}`, { method: 'DELETE' });
    } catch (err) {
      setManageError(err instanceof ApiError ? err.message : 'Poisto epäonnistui');
      return;
    }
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
      const res = await apiFetch<{ exerciseIds: string[]; rationale: string; contextUpdatedAt: string | null }>(
        '/ai/suggest-workout',
        {
        method: 'POST',
          body: JSON.stringify({ goal: aiGoal.trim() || undefined }),
        }
      );
      setSelectedIds(res.exerciseIds);
      setAiRationale(res.rationale);
      setAiNote(aiContextNote(res.contextUpdatedAt));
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

  const activeWorkout = getActiveWorkout();

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <span>🏋️</span> Suunnittele treeni
      </h1>

      <Link
        to="/ohjelma"
        className="mb-4 flex items-center justify-between rounded-2xl border border-sand-200 bg-sand-50 p-3 transition hover:border-sand-300"
      >
        <div>
          <div className="text-xs text-ink-muted">📋 Treeniohjelma</div>
          <div className="font-semibold text-ink">{planName ?? 'Tuo AI:n tekemä ohjelma'}</div>
        </div>
        <span className="text-terracotta">›</span>
      </Link>

      {activeWorkout && (
        <Link
          to={`/treeni/${activeWorkout.id}`}
          className="mb-4 block rounded-2xl border border-forest/40 bg-forest-100 p-3 transition hover:border-forest/70"
        >
          <div className="text-xs text-forest-700">▶️ Treeni kesken</div>
          <div className="font-semibold text-ink">Jatka: {activeWorkout.name}</div>
        </Link>
      )}

      {!showAiSuggest ? (
        <button
          onClick={() => setShowAiSuggest(true)}
          className="mb-4 w-full rounded-xl border border-terracotta/40 bg-sand-50 py-2.5 text-sm font-medium text-terracotta transition hover:border-terracotta/70"
        >
          ✨ Ehdota treeni
        </button>
      ) : (
        <div className="mb-4 rounded-2xl border border-terracotta/40 bg-sand-50 p-3">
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
              className="flex-1 rounded-lg border border-sand-200 py-2 text-sm text-ink-soft"
            >
              Peruuta
            </button>
            <button
              onClick={suggestWorkout}
              disabled={suggesting}
              className="flex-1 rounded-lg bg-terracotta py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {suggesting ? 'Ehdotetaan...' : 'Ehdota'}
            </button>
          </div>
          {aiError && <p className="mt-2 text-sm text-red-600">{aiError}</p>}
          {aiRationale && <p className="mt-2 text-sm text-ink-soft">{aiRationale}</p>}
          {aiRationale && aiNote && <p className="mt-1 text-[11px] text-ink-faint">🧠 {aiNote}</p>}
        </div>
      )}

      {templates.length > 0 && (
        <>
          <h2 className="mb-1.5 text-sm font-medium text-ink-soft">⭐ Pikavalinnat</h2>
          <div className="mb-4 flex flex-wrap gap-2">
            {templates.map((t) => (
              <button
                key={t._id}
                onClick={() => applyTemplate(t)}
                className="rounded-lg border border-sand-200 bg-sand-50 px-3 py-1.5 text-sm text-ink transition hover:border-sand-300"
              >
                {t.name}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mb-3 grid gap-2">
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
          className="min-w-0 flex-1 truncate rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-ink outline-none focus:border-terracotta/60"
        >
          {exercises.map((ex) => (
            <option key={ex._id} value={ex._id} className="bg-white">
              {ex.name}
            </option>
          ))}
        </select>
        <button
          onClick={addSelected}
          className="shrink-0 rounded-xl bg-sand-100 px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-sand-200"
        >
          Lisää liike
        </button>
      </div>

      <div className="mb-3 flex gap-2 text-sm">
        {!showNewExercise ? (
          <button onClick={() => setShowNewExercise(true)} className="-ml-2 px-2 py-2 text-terracotta">
            + Uusi liike
          </button>
        ) : null}
        <button onClick={() => setShowManage((v) => !v)} className="px-2 py-2 text-terracotta">
          {showManage ? 'Piilota liikelista' : 'Muokkaa liikelistaa'}
        </button>
      </div>

      {showNewExercise && (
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

      {showManage && manageError && <p className="mb-2 text-sm text-red-600">{manageError}</p>}
      {showManage && (
        <div className="mb-4 max-h-48 space-y-1 overflow-y-auto rounded-xl border border-sand-200 bg-sand-50 p-2">
          {exercises.map((ex) => (
            <div key={ex._id} className="flex items-center justify-between pl-1 text-sm">
              <span className="text-ink">{ex.name}</span>
              <button onClick={() => deleteExercise(ex._id)} className="px-3 py-2 text-red-600" aria-label={`Poista ${ex.name}`}>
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
            className="flex items-center justify-between rounded-xl border border-sand-200 bg-sand-50 py-1 pl-3"
          >
            <span className="min-w-0 truncate text-ink">{exerciseName(id)}</span>
            <button onClick={() => removeSelected(id)} className="shrink-0 px-3 py-2 text-sm text-red-600">
              Poista
            </button>
          </div>
        ))}
        {selectedIds.length === 0 && <p className="text-sm text-ink-faint">Ei vielä liikkeitä valittuna.</p>}
      </div>

      <label className="mb-3 flex items-center gap-2 text-sm text-ink-soft">
        <input
          type="checkbox"
          checked={saveAsTemplate}
          onChange={(e) => setSaveAsTemplate(e.target.checked)}
          className="h-5 w-5 rounded border-sand-200 bg-sand-50"
        />
        Tallenna myös pikavalinnaksi
      </label>

      <button
        onClick={save}
        disabled={saving || !name.trim() || selectedIds.length === 0}
        className="w-full rounded-xl bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
      >
        {saving ? '...' : 'Tallenna suunnitelma'}
      </button>
      {saved && <p className="mt-2 text-center text-sm text-terracotta">Tallennettu!</p>}
    </Layout>
  );
}
