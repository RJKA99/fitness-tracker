import { useLayoutEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { cachedGet } from '../api/cache';
import { getExercises } from '../api/exercises';
import { clearActiveWorkout } from '../utils/activeWorkout';
import { Layout } from '../components/Layout';
import { WorkoutForm } from '../components/WorkoutForm';
import { WEEKDAY_LABELS, formatDate, getMonthGrid, monthLabel, todayIso } from '../utils/dates';
import type { Exercise, NewRecord, Workout, WorkoutEntry } from '../types';

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

export function CalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [prBanner, setPrBanner] = useState<NewRecord[]>([]);

  const grid = useMemo(() => getMonthGrid(year, month), [year, month]);

  function loadWorkouts() {
    const from = grid[0].iso;
    const to = grid[grid.length - 1].iso;
    cachedGet<{ workouts: Workout[] }>(`/workouts?from=${from}&to=${to}`, (res) => setWorkouts(res.workouts));
  }

  useLayoutEffect(() => {
    loadWorkouts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  useLayoutEffect(() => {
    getExercises(setExercises);
  }, []);

  const workoutsByDay = useMemo(() => {
    const map: Record<string, Workout[]> = {};
    for (const w of workouts) {
      const key = dayKey(w.date);
      (map[key] ??= []).push(w);
    }
    return map;
  }, [workouts]);

  function prevMonth() {
    const d = new Date(Date.UTC(year, month - 1, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth());
  }

  function nextMonth() {
    const d = new Date(Date.UTC(year, month + 1, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth());
  }

  function exerciseName(id: string) {
    return exercises.find((e) => e._id === id)?.name ?? '';
  }

  function formatSet(set: WorkoutEntry['sets'][number]) {
    if (set.minutes !== undefined || set.kcal !== undefined) {
      return `${set.minutes ?? 0} min, ${set.kcal ?? 0} kcal`;
    }
    if (set.weightKg === undefined) {
      return `${set.reps ?? 0} toistoa`;
    }
    return `${set.weightKg ?? 0}×${set.reps ?? 0}`;
  }

  function formatEntries(entries: WorkoutEntry[]) {
    return entries.map((e) => `${exerciseName(e.exerciseId)} (${e.sets.map(formatSet).join(', ')})`).join(' · ');
  }

  async function saveNewWorkout(entries: WorkoutEntry[]) {
    const status = selectedDate > todayIso() ? 'planned' : 'done';
    await apiFetch('/workouts', {
      method: 'POST',
      body: JSON.stringify({ date: selectedDate, entries, status }),
    });
    setShowForm(false);
    loadWorkouts();
  }

  async function markDone(id: string) {
    const res = await apiFetch<{ workout: Workout; newRecords: NewRecord[] }>(`/workouts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'done' }),
    });
    clearActiveWorkout(id);
    setPrBanner(res.newRecords);
    loadWorkouts();
  }

  async function deleteWorkout(id: string) {
    await apiFetch(`/workouts/${id}`, { method: 'DELETE' });
    clearActiveWorkout(id);
    loadWorkouts();
  }

  const selectedWorkouts = workoutsByDay[selectedDate] ?? [];

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <span>📅</span> Kalenteri
      </h1>

      {prBanner.length > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-100 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-700">🎉 Uusi ennätys!</span>
            <button onClick={() => setPrBanner([])} className="text-xs text-amber-700/70 hover:text-amber-700">
              Sulje
            </button>
          </div>
          <div className="space-y-0.5">
            {prBanner.map((r) => (
              <div key={r.exerciseId} className="text-sm text-ink">
                {r.exerciseName}: {r.value}
                {r.metric === 'weight' ? ' kg' : ' toistoa'}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between">
        <button onClick={prevMonth} className="rounded-lg bg-sand-50 px-3 py-1.5 text-ink">
          ‹
        </button>
        <span className="font-medium text-ink">{monthLabel(year, month)}</span>
        <button onClick={nextMonth} className="rounded-lg bg-sand-50 px-3 py-1.5 text-ink">
          ›
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center text-xs text-ink-faint">
        {WEEKDAY_LABELS.map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {grid.map((cell) => {
          const dayWorkouts = workoutsByDay[cell.iso] ?? [];
          const hasDone = dayWorkouts.some((w) => w.status !== 'planned');
          const hasPlanned = dayWorkouts.some((w) => w.status === 'planned');
          const isSelected = cell.iso === selectedDate;
          return (
            <button
              key={cell.iso}
              onClick={() => {
                setSelectedDate(cell.iso);
                setShowForm(false);
              }}
              className={`flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition ${
                !cell.isCurrentMonth ? 'text-ink-whisper' : 'text-ink'
              } ${isSelected ? 'bg-terracotta/20 ring-1 ring-terracotta/50' : 'hover:bg-sand-50'} ${
                cell.isToday ? 'font-bold text-terracotta' : ''
              }`}
            >
              {cell.day}
              <span className="mt-0.5 flex h-1.5 gap-0.5">
                {hasDone && <span className="h-1.5 w-1.5 rounded-full bg-forest" />}
                {hasPlanned && <span className="h-1.5 w-1.5 rounded-full border border-amber-500" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        <h2 className="mb-2 font-medium text-ink">{formatDate(selectedDate)}</h2>

        <div className="space-y-2">
          {selectedWorkouts.map((w) => (
            <div key={w._id} className="rounded-xl border border-sand-200 bg-sand-50 p-3">
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    w.status === 'planned' ? 'bg-amber-100 text-amber-700' : 'bg-forest-100 text-forest-700'
                  }`}
                >
                  {w.status === 'planned' ? 'Suunniteltu' : 'Tehty'}
                </span>
                <div className="flex gap-2">
                  {w.status === 'planned' && (
                    <button onClick={() => markDone(w._id)} className="text-sm text-terracotta">
                      Merkitse tehdyksi
                    </button>
                  )}
                  <Link to={`/treeni/${w._id}`} className="text-sm text-terracotta">
                    Muokkaa
                  </Link>
                  <button onClick={() => deleteWorkout(w._id)} className="text-sm text-red-600">
                    Poista
                  </button>
                </div>
              </div>
              {w.name && <p className="mb-0.5 font-medium text-ink">{w.name}</p>}
              <p className="text-sm text-ink-soft">{formatEntries(w.entries)}</p>
            </div>
          ))}
          {selectedWorkouts.length === 0 && !showForm && (
            <p className="text-sm text-ink-faint">Ei treenejä tälle päivälle.</p>
          )}
        </div>

        {!showForm ? (
          <button
            onClick={() => setShowForm(true)}
            className="mt-3 w-full rounded-xl border border-sand-200 bg-sand-50 py-2.5 text-sm font-medium text-terracotta"
          >
            + Lisää treeni
          </button>
        ) : (
          <div className="mt-3">
            <WorkoutForm
              exercises={exercises}
              onExerciseCreated={(ex) =>
                setExercises((prev) => [...prev, ex].sort((a, b) => a.name.localeCompare(b.name)))
              }
              onSave={saveNewWorkout}
              saveLabel={selectedDate > todayIso() ? 'Suunnittele treeni' : 'Tallenna treeni'}
            />
          </div>
        )}
      </div>
    </Layout>
  );
}
