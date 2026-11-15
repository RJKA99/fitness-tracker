import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { clearCache } from '../api/cache';
import { clearActiveWorkout } from '../utils/activeWorkout';
import type { AuthUser, RegisterProfileFields } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, profile: RegisterProfileFields) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// The last signed-in user, so a reopened app renders its pages (from the
// GET cache) immediately instead of a blank "Ladataan…" while /auth/me — and
// on a cold start, the database connection behind it — catches up.
const USER_KEY = 'auth-user';

function readStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function storeUser(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // ignore unavailable storage
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(readStoredUser);
  const [loading, setLoading] = useState(() => readStoredUser() === null);

  const setUser = useCallback((next: AuthUser | null) => {
    storeUser(next);
    setUserState(next);
  }, []);

  // Verifies the session in the background. Only an actual 401 signs the
  // user out; a server or network error (cold start, database hiccup,
  // offline) keeps the remembered user so cached pages stay usable.
  useEffect(() => {
    apiFetch<{ user: AuthUser }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch((err) => {
        // 401: session expired; 404: the account no longer exists.
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          clearCache();
          clearActiveWorkout();
          setUser(null);
        } else if (!readStoredUser()) {
          setUser(null);
        }
      })
      .finally(() => setLoading(false));
  }, [setUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(res.user);
  }, [setUser]);

  const register = useCallback(async (email: string, password: string, profile: RegisterProfileFields) => {
    const res = await apiFetch<{ user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...profile }),
    });
    setUser(res.user);
  }, [setUser]);

  const logout = useCallback(async () => {
    await apiFetch('/auth/logout', { method: 'POST' });
    clearCache();
    clearActiveWorkout();
    setUser(null);
  }, [setUser]);

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
