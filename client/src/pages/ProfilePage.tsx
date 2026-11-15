import { useEffect, useState } from 'react';
import { AiContextCard } from '../components/AiContextCard';
import { Link } from 'react-router-dom';
import { apiFetch, ApiError } from '../api/client';
import { Layout } from '../components/Layout';
import { formatDate, todayIso } from '../utils/dates';
import { HealthSyncGuide } from '../components/HealthSyncGuide';
import { useAuth } from '../context/AuthContext';
import type { ActivityLevel, ApiKeySummary, Profile, Sex } from '../types';

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: 'sedentary', label: 'Istuva (ei liikuntaa)' },
  { value: 'light', label: 'Kevyt (1-3 krt/vko)' },
  { value: 'moderate', label: 'Kohtalainen (3-5 krt/vko)' },
  { value: 'active', label: 'Aktiivinen (6-7 krt/vko)' },
  { value: 'very_active', label: 'Erittäin aktiivinen (raskas työ/2x päivässä)' },
];

const inputClass =
  'w-full rounded-lg border border-sand-200 bg-sand-50 px-3 py-2.5 text-ink placeholder-ink-faint outline-none transition focus:border-terracotta/60 focus:ring-2 focus:ring-terracotta/20';

export function ProfilePage() {
  const { user } = useAuth();
  const [heightCm, setHeightCm] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<Sex>('male');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [apiKeys, setApiKeys] = useState<ApiKeySummary[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [exporting, setExporting] = useState(false);

  function loadApiKeys() {
    apiFetch<{ apiKeys: ApiKeySummary[] }>('/api-keys').then((res) => setApiKeys(res.apiKeys));
  }

  useEffect(() => {
    apiFetch<{ profile: Profile }>('/profile').then((res) => {
      if (res.profile.heightCm !== null) setHeightCm(String(res.profile.heightCm));
      if (res.profile.birthDate !== null) setBirthDate(res.profile.birthDate.slice(0, 10));
      if (res.profile.sex !== null) setSex(res.profile.sex);
      if (res.profile.activityLevel !== null) setActivityLevel(res.profile.activityLevel);
    });
    loadApiKeys();
  }, []);

  async function createApiKey() {
    if (!newKeyName.trim() || creatingKey) return;
    setCreatingKey(true);
    try {
      const res = await apiFetch<{ key: string }>('/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      setCreatedKey(res.key);
      setNewKeyName('');
      loadApiKeys();
    } finally {
      setCreatingKey(false);
    }
  }

  async function revokeApiKey(id: string) {
    if (revokingKeyId) return;
    setRevokingKeyId(id);
    try {
      await apiFetch(`/api-keys/${id}`, { method: 'DELETE' });
      loadApiKeys();
    } finally {
      setRevokingKeyId(null);
    }
  }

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

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('Uuden salasanan tulee olla vähintään 8 merkkiä');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Uudet salasanat eivät täsmää');
      return;
    }
    setPasswordSaving(true);
    try {
      await apiFetch('/profile/password', {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2000);
    } catch (err) {
      setPasswordError(err instanceof ApiError ? err.message : 'Salasanan vaihto epäonnistui');
    } finally {
      setPasswordSaving(false);
    }
  }

  async function exportData() {
    setExporting(true);
    try {
      const data = await apiFetch('/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fitness-tracker-export-${todayIso()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <span>👤</span> Profiili
      </h1>

      <Link
        to="/ohje"
        className="mb-4 flex items-center justify-between rounded-2xl border border-sand-200 bg-sand-50 p-3 transition hover:border-sand-300"
      >
        <span className="font-medium text-ink">📖 Ohjeet: ohjelma, treenin kirjaus, kehitys</span>
        <span className="text-terracotta">›</span>
      </Link>

      <form onSubmit={save} className="space-y-3 rounded-2xl border border-sand-200 bg-sand-50 p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Pituus (cm)</label>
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
          <label className="mb-1 block text-xs font-medium text-ink-muted">Syntymäaika</label>
          <input
            type="date"
            required
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            className={inputClass}
          />
        </div>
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

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
        >
          {saving ? '...' : 'Tallenna'}
        </button>
        {saved && <p className="text-center text-sm text-terracotta">Tallennettu!</p>}
      </form>

      <h2 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-ink">
        <span>🧠</span> Oma tilanne (AI)
      </h2>
      <AiContextCard />

      <h2 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-ink">
        <span>🔒</span> Vaihda salasana
      </h2>
      <form onSubmit={changePassword} className="space-y-3 rounded-2xl border border-sand-200 bg-sand-50 p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Nykyinen salasana</label>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Uusi salasana (väh. 8 merkkiä)</label>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-muted">Vahvista uusi salasana</label>
          <input
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={inputClass}
          />
        </div>

        {passwordError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{passwordError}</p>}

        <button
          type="submit"
          disabled={passwordSaving}
          className="w-full rounded-lg bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
        >
          {passwordSaving ? '...' : 'Vaihda salasana'}
        </button>
        {passwordSaved && <p className="text-center text-sm text-terracotta">Salasana vaihdettu!</p>}
      </form>

      <h2 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-ink">
        <span>📦</span> Oma data
      </h2>
      <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
        <p className="mb-3 text-sm text-ink-muted">
          Lataa koko historiasi (treenit, ruoka, paino, askeleet) yhtenä JSON-tiedostona.
        </p>
        <button
          onClick={exportData}
          disabled={exporting}
          className="w-full rounded-lg border border-sand-200 py-2.5 text-sm font-medium text-ink transition hover:border-sand-300 disabled:opacity-50"
        >
          {exporting ? 'Kootaan...' : 'Vie oma data (JSON)'}
        </button>
      </div>

      <h2 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-ink">
        <span>🔑</span> API-avaimet
      </h2>
      <p className="mb-3 text-sm text-ink-muted">
        API-avainta käytetään esim. Apple Health -askelsynkkaukseen iOS Shortcuts -automaatiosta.
      </p>

      {createdKey && (
        <div className="mb-3 rounded-xl border border-terracotta/40 bg-sand-50 p-3">
          <p className="mb-1 text-xs text-terracotta">
            Avain näytetään vain kerran — kopioi se nyt Shortcutsiin, sitä ei voi hakea uudelleen.
          </p>
          <code className="block break-all rounded-lg bg-sand-200 px-2 py-1.5 text-xs text-ink">{createdKey}</code>
          <button
            onClick={() => setCreatedKey(null)}
            className="mt-2 text-xs text-ink-muted transition hover:text-ink"
          >
            Piilota
          </button>
        </div>
      )}

      <div className="space-y-1.5">
        {apiKeys.map((key) => (
          <div
            key={key._id}
            className="flex items-center justify-between rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5"
          >
            <div>
              <div className="text-sm font-medium text-ink">{key.name}</div>
              <div className="text-xs text-ink-faint">
                {key.keyPrefix}… · {key.lastUsedAt ? `käytetty ${formatDate(key.lastUsedAt)}` : 'ei käytetty'}
              </div>
            </div>
            <button
              onClick={() => revokeApiKey(key._id)}
              disabled={revokingKeyId === key._id}
              className="-my-2 -mr-2 shrink-0 px-3 py-2 text-sm text-red-600 disabled:opacity-50"
            >
              {revokingKeyId === key._id ? '...' : 'Poista'}
            </button>
          </div>
        ))}
      </div>

      <div className="mt-2 flex gap-2">
        <input
          type="text"
          placeholder="Nimi, esim. Shortcuts"
          value={newKeyName}
          onChange={(e) => setNewKeyName(e.target.value)}
          className={inputClass}
        />
        <button
          onClick={createApiKey}
          disabled={creatingKey}
          className="shrink-0 rounded-lg bg-sand-100 px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-sand-200 disabled:opacity-50"
        >
          {creatingKey ? '...' : 'Luo'}
        </button>
      </div>

      <HealthSyncGuide />

      {user?.role === 'admin' && (
        <Link
          to="/admin"
          className="mt-6 block rounded-lg border border-sand-200 px-3 py-2.5 text-center text-sm font-medium text-ink transition hover:border-sand-300"
        >
          🛠️ Admin
        </Link>
      )}
    </Layout>
  );
}
