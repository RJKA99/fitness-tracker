import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import type { ActivityLevel, Profile, Sex } from '../types';

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: 'sedentary', label: 'Istuva (ei liikuntaa)' },
  { value: 'light', label: 'Kevyt (1-3 krt/vko)' },
  { value: 'moderate', label: 'Kohtalainen (3-5 krt/vko)' },
  { value: 'active', label: 'Aktiivinen (6-7 krt/vko)' },
  { value: 'very_active', label: 'Erittäin aktiivinen (raskas työ/2x päivässä)' },
];

const inputClass =
  'w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-white placeholder-slate-500 outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20';

export function ProfilePage() {
  const [heightCm, setHeightCm] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ profile: Profile }>('/profile').then((res) => {
      if (res.profile.heightCm !== null) setHeightCm(String(res.profile.heightCm));
      if (res.profile.birthDate !== null) setBirthDate(res.profile.birthDate.slice(0, 10));
      if (res.profile.sex !== null) setSex(res.profile.sex);
      if (res.profile.activityLevel !== null) setActivityLevel(res.profile.activityLevel);
    });
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiFetch('/profile', {
        method: 'PUT',
        body: JSON.stringify({ heightCm: Number(heightCm), birthDate, sex, activityLevel }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError('Tallennus epäonnistui');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-white">
        <span>👤</span> Profiili
      </h1>

      <form onSubmit={save} className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">Pituus (cm)</label>
          <input
            type="number"
            required
            inputMode="decimal"
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">Syntymäaika</label>
          <input
            type="date"
            required
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">Sukupuoli</label>
          <select value={sex} onChange={(e) => setSex(e.target.value as Sex)} className={inputClass}>
            <option value="male" className="bg-slate-900">
              Mies
            </option>
            <option value="female" className="bg-slate-900">
              Nainen
            </option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-400">Aktiivisuus</label>
          <select
            value={activityLevel}
            onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
            className={inputClass}
          >
            {ACTIVITY_LEVELS.map((a) => (
              <option key={a.value} value={a.value} className="bg-slate-900">
                {a.label}
              </option>
            ))}
          </select>
        </div>

        {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-emerald-500 py-2.5 font-medium text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {saving ? '...' : 'Tallenna'}
        </button>
        {saved && <p className="text-center text-sm text-emerald-400">Tallennettu!</p>}
      </form>
    </Layout>
  );
}
