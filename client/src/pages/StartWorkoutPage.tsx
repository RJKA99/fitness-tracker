import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { getExercises } from '../api/exercises';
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
    getExercises(setExercises);
  }, [id]);

  // PATCHes run one at a time, in order — otherwise a slow earlier autosave
  // can land after a newer one (or after finish()) and roll the workout
  // back to older sets.
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  function enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = saveQueue.current.catch(() => {}).then(fn);
    saveQueue.current = next;
    return next;
  }

  async function finish(entries: WorkoutEntry[]) {
    const res = await enqueue(() =>
      apiFetch<{ workout: Workout; newRecords: NewRecord[] }>(`/workouts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ entries, status: 'done' }),
      })
    );
    navigate('/', { replace: true, state: { newRecords: res.newRecords } });
  }

  // Saves sets/reps as the user fills them in, without touching `status` —
  // the workout stays 'planned' until finish() explicitly marks it done.
  async function autosave(entries: WorkoutEntry[], opts?: { keepalive?: boolean }) {
    const send = () =>
      apiFetch(`/workouts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ entries }),
        keepalive: opts?.keepalive,
      });
    // keepalive flushes happen as the page is going away, so they can't
    // wait their turn in the queue.
    await (opts?.keepalive ? send() : enqueue(send));
  }

  if (!workout || !exercises) {
    return (
      <Layout>
        <p className="text-sm text-ink-muted">Ladataan...</p>
      </Layout>
    );
  }

  return (
    <Layout>
      <h1 className="mb-1 flex items-center gap-2 text-xl font-bold text-ink">
        <span>🏋️</span> {workout.name || 'Treeni'}
      </h1>
      <p className="mb-4 text-sm text-ink-muted">{formatDate(workout.date)}</p>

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
