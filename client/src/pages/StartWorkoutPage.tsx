import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { WorkoutForm } from '../components/WorkoutForm';
import { formatDate } from '../utils/dates';
import type { Exercise, NewRecord, Workout, WorkoutEntry } from '../types';

export function StartWorkoutPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [workout, setWorkout] = useState<Workout | null>(null);
  // null (not []) until loaded — WorkoutForm's initial entries defaulting
  // needs the real exercise list (to tell cardio from strength) the moment
  // it mounts, and the workout fetch alone often resolves first.
  const [exercises, setExercises] = useState<Exercise[] | null>(null);

  useEffect(() => {
    apiFetch<{ workout: Workout }>(`/workouts/${id}`).then((res) => setWorkout(res.workout));
    apiFetch<{ exercises: Exercise[] }>('/exercises').then((res) => setExercises(res.exercises));
  }, [id]);

  async function finish(entries: WorkoutEntry[]) {
    const res = await apiFetch<{ workout: Workout; newRecords: NewRecord[] }>(`/workouts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ entries, status: 'done' }),
    });
    navigate('/', { replace: true, state: { newRecords: res.newRecords } });
  }

  // Saves sets/reps as the user fills them in, without touching `status` —
  // the workout stays 'planned' until finish() explicitly marks it done.
  async function autosave(entries: WorkoutEntry[], opts?: { keepalive?: boolean }) {
    await apiFetch(`/workouts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ entries }),
      keepalive: opts?.keepalive,
    });
  }

  if (!workout || !exercises) {
    return (
      <Layout>
        <p className="text-sm text-slate-400">Ladataan...</p>
      </Layout>
    );
  }

  return (
    <Layout>
      <h1 className="mb-1 flex items-center gap-2 text-xl font-bold text-white">
        <span>🏋️</span> {workout.name || 'Treeni'}
      </h1>
      <p className="mb-4 text-sm text-slate-400">{formatDate(workout.date)}</p>

      <WorkoutForm
        exercises={exercises}
        initialEntries={workout.entries}
        onExerciseCreated={(ex) =>
          setExercises((prev) => [...(prev ?? []), ex].sort((a, b) => a.name.localeCompare(b.name)))
        }
        onSave={finish}
        onAutosave={autosave}
        saveLabel={workout.status === 'done' ? 'Tallenna muutokset' : 'Merkitse tehdyksi'}
      />
    </Layout>
  );
}
