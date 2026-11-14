// Remembers the planned workout currently being done on this device, so the
// Treeni tab and the Tänään page can jump straight back into it instead of
// the planning page. Expires after MAX_AGE_MS without activity so an
// abandoned workout doesn't hijack the tab forever.

const KEY = 'active-workout';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export interface ActiveWorkout {
  id: string;
  name: string;
  touchedAt: number;
}

export function getActiveWorkout(): ActiveWorkout | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const active = JSON.parse(raw) as ActiveWorkout;
    if (Date.now() - active.touchedAt > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return active;
  } catch {
    return null;
  }
}

export function setActiveWorkout(id: string, name: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, name, touchedAt: Date.now() }));
  } catch {
    // ignore unavailable storage
  }
}

// Clears the marker, or only if it points at `id` when one is given.
export function clearActiveWorkout(id?: string) {
  try {
    if (id && getActiveWorkout()?.id !== id) return;
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
