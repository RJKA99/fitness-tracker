import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { cachedGet, setCache } from '../api/cache';
import { getExercises } from '../api/exercises';
import { Layout } from '../components/Layout';
import { WorkoutForm } from '../components/WorkoutForm';
import { formatDate } from '../utils/dates';
import { clearActiveWorkout, setActiveWorkout } from '../utils/activeWorkout';
import type { Exercise, NewRecord, Workout, WorkoutEntry, WorkoutSet } from '../types';

export function StartWorkoutPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [workout, setWorkout] = useState<Workout | null>(null);
  // null (not []) until loaded — WorkoutForm's initial entries defaulting
  // needs the real exercise list (to tell cardio from strength) the moment
  // it mounts, and the workout fetch alone often resolves first.
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  // The workout may first come from cache. WorkoutForm only reads its
  // initial entries once, so until the fresh copy lands the form stays
  // disabled, then remounts (via `key`) with the fresh entries — a stale
  // cached copy is never editable and so can never be autosaved.
  const [fresh, setFresh] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lastResults, setLastResults] = useState<Record<string, { sets: WorkoutSet[] }>>({});

  useLayoutEffect(() => {
    setFresh(false);
    setLoadFailed(false);
    cachedGet<{ workout: Workout }>(`/workouts/${id}`, (res) => setWorkout(res.workout))
      .then(() => setFresh(true))
      .catch((err) => {
        // Deleted (or someone else's) workout: drop the "continue" marker.
        if (err instanceof ApiError && err.status === 404) clearActiveWorkout(id);
        setLoadFailed(true);
      });
    getExercises(setExercises);
  }, [id]);

  // "Viimeksi …" per exercise — the previous time each was done.
  const exerciseIdsKey = workout?.entries.map((e) => e.exerciseId).join(',') ?? '';
  useEffect(() => {
    if (!exerciseIdsKey) return;
    apiFetch<{ results: Record<string, { sets: WorkoutSet[] }> }>(
      `/workouts/last-results?exerciseIds=${exerciseIdsKey}&exclude=${id}`
    )
      .then((res) => setLastResults(res.results))
      .catch(() => {});
  }, [exerciseIdsKey, id]);

  // A planned workout opened here is "in progress" — the Treeni tab and
  // Tänään page link back to it until it's marked done.
  useEffect(() => {
    if (!workout || !fresh) return;
    if (workout.status === 'planned') setActiveWorkout(workout._id, workout.name || 'Treeni');
    else clearActiveWorkout(workout._id);
  }, [workout, fresh]);

  function cacheSaved(saved: Workout) {
    setCache(`/workouts/${id}`, { workout: saved });
  }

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
    cacheSaved(res.workout);
    clearActiveWorkout(id);
    navigate('/', { replace: true, state: { newRecords: res.newRecords } });
  }

  // Saves sets/reps as the user fills them in, without touching `status` —
  // the workout stays 'planned' until finish() explicitly marks it done.
  async function autosave(entries: WorkoutEntry[], opts?: { keepalive?: boolean }) {
    const send = () =>
      apiFetch<{ workout: Workout }>(`/workouts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ entries }),
        keepalive: opts?.keepalive,
      }).then((res) => {
        cacheSaved(res.workout);
        if (res.workout.status === 'planned') setActiveWorkout(res.workout._id, res.workout.name || 'Treeni');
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
      <div className="mb-4 flex items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">{formatDate(workout.date)}</p>
        <Link to="/treeni" className="-mr-2 px-2 py-2 text-sm text-terracotta">
          Suunnittele uusi
        </Link>
      </div>

      {loadFailed && (
        <p className="mb-3 text-sm text-red-600">Treenin lataus epäonnistui — näytetään tallennettu versio.</p>
      )}
      <WorkoutForm
        key={fresh ? 'fresh' : 'cached'}
        disabled={!fresh}
        exercises={exercises}
        initialEntries={workout.entries}
        onExerciseCreated={(ex) =>
          setExercises((prev) => [...(prev ?? []), ex].sort((a, b) => a.name.localeCompare(b.name)))
        }
        onSave={finish}
        requireSets
        lastResults={lastResults}
        onAutosave={autosave}
        saveLabel={workout.status === 'done' ? 'Tallenna muutokset' : 'Merkitse tehdyksi'}
      />
    </Layout>
  );
}
