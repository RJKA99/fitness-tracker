import { apiFetch } from './client';
import { todayIso } from '../utils/dates';
import type { Plan, PlanNextUp, Workout } from '../types';

export type ActivePlanResponse = { plan: Plan | null; nextUp: PlanNextUp[] };

// Today's local date goes along so "N pv sitten" counts calendar days in
// the user's timezone, not the server's.
export const activePlanPath = () => `/plans/active?today=${todayIso()}`;

// "Aloita": creates (or reopens) today's planned workout for a plan workout.
export async function startPlanWorkout(planId: string, workoutKey: string): Promise<Workout> {
  const res = await apiFetch<{ workout: Workout }>(`/plans/${planId}/start`, {
    method: 'POST',
    body: JSON.stringify({ workoutKey, date: todayIso() }),
  });
  return res.workout;
}

export function fetchPlanPrompt(): Promise<string> {
  return apiFetch<{ prompt: string }>('/plans/prompt').then((res) => res.prompt);
}

export async function fetchPlanExport(planId: string): Promise<string> {
  const res = await fetch(`/api/plans/${planId}/export`, { credentials: 'include' });
  if (!res.ok) throw new Error('Vienti epäonnistui');
  return res.text();
}
