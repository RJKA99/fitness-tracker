import { apiFetch } from './client';

const STORAGE_PREFIX = 'get-cache:';
const memory = new Map<string, unknown>();

// Stale-while-revalidate GET: `onData` fires synchronously with the last
// response seen for this path (memory, then localStorage) and again once
// the fresh response arrives — so pages render last-known numbers instead
// of an empty "0 kcal" state while the request is in flight. Call it from
// a useLayoutEffect to get the cached render in before first paint.
// Only for read-only display data: never for something that seeds
// editable form state (e.g. a single workout), where a stale first value
// would stick and later be saved back over newer data.
export function cachedGet<T>(path: string, onData: (data: T) => void): Promise<void> {
  let cached = memory.get(path) as T | undefined;
  if (cached === undefined) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + path);
      if (raw) cached = JSON.parse(raw) as T;
    } catch {
      // ignore unavailable/corrupt storage
    }
  }
  if (cached !== undefined) onData(cached);

  return apiFetch<T>(path).then((fresh) => {
    memory.set(path, fresh);
    try {
      localStorage.setItem(STORAGE_PREFIX + path, JSON.stringify(fresh));
    } catch {
      // ignore (quota, private mode)
    }
    onData(fresh);
  });
}

// Called on logout so the next account on this device never sees the
// previous one's cached data.
export function clearCache() {
  memory.clear();
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}
