import { useState } from 'react';
import { parseDecimal } from '../utils/number';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../api/client';
import type { ActivityLevel, Sex } from '../types';

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: 'sedentary', label: 'Istuva (ei liikuntaa)' },
  { value: 'light', label: 'Kevyt (1-3 krt/vko)' },
  { value: 'moderate', label: 'Kohtalainen (3-5 krt/vko)' },
  { value: 'active', label: 'Aktiivinen (6-7 krt/vko)' },
  { value: 'very_active', label: 'Erittäin aktiivinen (raskas työ/2x päivässä)' },
];

const inputClass =
  'w-full rounded-lg border border-sand-200 bg-sand-50 px-3 py-2.5 text-ink placeholder-ink-faint outline-none transition focus:border-terracotta/60 focus:ring-2 focus:ring-terracotta/20';

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(email, password, {
          heightCm: parseDecimal(heightCm),
          weightKg: parseDecimal(weightKg),
          birthDate,
          sex,
          activityLevel,
        });
      }
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Jotain meni pieleen');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-sand-100 px-4 py-10">
      <div className="pointer-events-none fixed left-1/2 top-0 h-80 w-80 -translate-x-1/2 -translate-y-1/3 rounded-full bg-forest/20 blur-3xl" />
      <div className="pointer-events-none fixed bottom-0 right-0 h-72 w-72 translate-x-1/4 translate-y-1/4 rounded-full bg-terracotta-400/10 blur-3xl" />

      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-sm space-y-6 rounded-2xl border border-sand-200 bg-sand-50 p-8 shadow-2xl backdrop-blur"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-terracotta/15 text-2xl">
            🏋️
          </div>
          <div className="text-center">
            <h1 className="text-xl font-semibold text-ink">Fitness</h1>
            <p className="mt-1 text-sm text-ink-muted">
              {mode === 'login' ? 'Kirjaudu jatkaaksesi seurantaa' : 'Luo tili aloittaaksesi'}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Sähköposti</label>
            <input
              type="email"
              required
              placeholder="nimi@esimerkki.fi"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Salasana</label>
            <input
              type="password"
              required
              minLength={8}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-muted">Pituus (cm)</label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    placeholder="175"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-muted">Paino (kg)</label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    placeholder="75"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-muted">Syntymäaika</label>
                <input
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-muted">Sukupuoli</label>
                  <select value={sex} onChange={(e) => setSex(e.target.value as Sex)} className={inputClass}>
                    <option value="male" className="bg-white">
                      Mies
                    </option>
                    <option value="female" className="bg-white">
                      Nainen
                    </option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-muted">Aktiivisuus</label>
                  <select
                    value={activityLevel}
                    onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                    className={inputClass}
                  >
                    {ACTIVITY_LEVELS.map((a) => (
                      <option key={a.value} value={a.value} className="bg-white">
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
        >
          {submitting ? '...' : mode === 'login' ? 'Kirjaudu' : 'Luo tili'}
        </button>

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setError(null);
          }}
          className="w-full text-center text-sm text-ink-muted transition hover:text-ink"
        >
          {mode === 'login' ? 'Luo tili' : 'Takaisin kirjautumiseen'}
        </button>
      </form>
    </div>
  );
}
