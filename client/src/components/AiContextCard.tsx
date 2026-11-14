import { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';

const MAX_LENGTH = 2000;

const PLACEHOLDER = `Esim.
Treenaan 4–6 kertaa viikossa, ei kiinteitä päiviä.
Jako: Jalat 1 · Selkä · Rinta+kädet · Jalat 2 · Vatsat kotona.
Tavoite: pakarat ja selkä, hauikset toissijaisia.
Vasen olkapää arka – ei niskan takaa -liikkeitä.
Tällä hetkellä kiireinen jakso, treenit max 60 min.`;

// "Oma tilanne": free text the training AI features (workout suggestion,
// progress analysis) include in their prompts — see server routes/ai.ts.
export function AiContextCard() {
  const [text, setText] = useState('');
  const [savedText, setSavedText] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ text: string; updatedAt: string | null }>('/profile/ai-context').then((res) => {
      setText(res.text);
      setSavedText(res.text);
      setUpdatedAt(res.updatedAt);
    });
  }, []);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ text: string; updatedAt: string | null }>('/profile/ai-context', {
        method: 'PUT',
        body: JSON.stringify({ text }),
      });
      setText(res.text);
      setSavedText(res.text);
      setUpdatedAt(res.updatedAt);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tallennus epäonnistui');
    } finally {
      setSaving(false);
    }
  }

  const dirty = text !== savedText;

  return (
    <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
      <p className="mb-2 text-xs text-ink-muted">
        Kerro tilanteestasi: treenijako, tavoitteet, vammat, aikataulu. Teksti liitetään treeniehdotuksiin ja
        kehitysanalyyseihin, joten päivitä sitä kun tilanne muuttuu.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))}
        placeholder={PLACEHOLDER}
        rows={7}
        className="w-full rounded-lg border border-sand-200 bg-white/60 px-3 py-2.5 text-sm text-ink placeholder-ink-faint outline-none transition focus:border-terracotta/60 focus:ring-2 focus:ring-terracotta/20"
      />
      <div className="mt-1 flex justify-between text-[11px] text-ink-faint">
        <span>{updatedAt ? `Päivitetty ${new Date(updatedAt).toLocaleDateString('fi-FI')}` : 'Ei vielä tallennettu'}</span>
        <span>
          {text.length} / {MAX_LENGTH}
        </span>
      </div>
      {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
      <button
        onClick={save}
        disabled={saving || !dirty}
        className="mt-3 w-full rounded-lg bg-terracotta py-2.5 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
      >
        {saving ? '...' : dirty ? 'Tallenna' : 'Tallennettu'}
      </button>
    </div>
  );
}
