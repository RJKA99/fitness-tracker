import { apiFetch } from './client';
import type { Exercise } from '../types';

const STORAGE_KEY = 'exercises-cache';

// The exercise catalog changes rarely but every workout page blocks on it,
// so serve the last-known list immediately (memory, then localStorage) and
// refresh it in the background — `onData` fires once with the cached copy
// (if any) and again when the fresh list arrives.
let memory: Exercise[] | null = null;

export function getExercises(onData: (exercises: Exercise[]) => void): Promise<void> {
  if (!memory) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) memory = JSON.parse(raw) as Exercise[];
    } catch {
      // ignore unavailable/corrupt storage
    }
  }
  if (memory) onData(memory);
  return apiFetch<{ exercises: Exercise[] }>('/exercises').then((res) => {
    memory = res.exercises;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(res.exercises));
    } catch {
      // ignore
    }
    onData(res.exercises);
  });
}
