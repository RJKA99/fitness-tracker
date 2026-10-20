import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { WorkoutForm } from '../components/WorkoutForm';
import { todayIso } from '../utils/dates';
import type { Exercise, WorkoutEntry } from '../types';

export function LogWorkoutPage() {
  const [exercises, setExercises] = useState<Exercise[]>([]);

  useEffect(() => {
    apiFetch<{ exercises: Exercise[] }>('/exercises').then((res) => setExercises(res.exercises));
  }, []);

  async function saveWorkout(entries: WorkoutEntry[]) {
    await apiFetch('/workouts', {
      method: 'POST',
      body: JSON.stringify({ date: todayIso(), entries }),
    });
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-white">
        <span>🏋️</span> Kirjaa treeni
      </h1>
      <WorkoutForm
        exercises={exercises}
        onExerciseCreated={(ex) => setExercises((prev) => [...prev, ex].sort((a, b) => a.name.localeCompare(b.name)))}
        onSave={saveWorkout}
        saveLabel="Tallenna treeni"
      />
    </Layout>
  );
}
