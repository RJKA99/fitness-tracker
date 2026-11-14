import { cachedGet } from './cache';
import type { Exercise } from '../types';

// The exercise catalog changes rarely but every workout page blocks on it.
export function getExercises(onData: (exercises: Exercise[]) => void): Promise<void> {
  return cachedGet<{ exercises: Exercise[] }>('/exercises', (res) => onData(res.exercises));
}
