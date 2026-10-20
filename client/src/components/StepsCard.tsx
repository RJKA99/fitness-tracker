import { useState } from 'react';
import { apiFetch } from '../api/client';
import { formatDate, todayIso } from '../utils/dates';
import type { StepEntry } from '../types';

const HISTORY_DAYS = 14;

export function StepsCard({
  steps,
  healthConnected,
  onSave,
}: {
  steps: number | null;
  healthConnected: boolean;
  onSave: (value: number) => Promise<void>;
}) {
  const [mode, setMode] = useState<'view' | 'history' | 'edit'>('view');
  const [history, setHistory] = useState<StepEntry[]>([]);
  const [input, setInput] = useState(steps !== null ? String(steps) : '');
  const [saving, setSaving] = useState(false);

  async function openHistory() {
    const to = todayIso();
    const from = new Date();
    from.setDate(from.getDate() - (HISTORY_DAYS - 1));
    const res = await apiFetch<{ stepEntries: StepEntry[] }>(
      `/step-entries?from=${from.toISOString().slice(0, 10)}&to=${to}`
    );
    setHistory(res.stepEntries);
    setMode('history');
  }

  function startEdit() {
    setInput(steps !== null ? String(steps) : '');
    setMode('edit');
  }

  async function save() {
    const n = Number(input);
    if (!n) return;
    setSaving(true);
    try {
      await onSave(n);
      setMode('view');
    } finally {
      setSaving(false);
    }
  }

  if (mode === 'edit') {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-white/5 p-4">
        <div className="mb-2 text-xs text-slate-400">👟 Askeleet</div>
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            placeholder="askeleet"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none focus:border-emerald-500/60"
          />
          <button onClick={save} disabled={saving} className="rounded-lg bg-emerald-500 px-2 py-1 text-sm font-medium text-slate-950">
            ✓
          </button>
          <button
            onClick={() => setMode(healthConnected ? 'history' : 'view')}
            className="rounded-lg bg-white/10 px-2 py-1 text-sm text-slate-300"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'history') {
    return (
      <div className="col-span-2 rounded-2xl border border-white/10 bg-white/5 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs text-slate-400">👟 Askelhistoria</span>
          <button onClick={() => setMode('view')} className="text-xs text-slate-400">
            Sulje
          </button>
        </div>
        <div className="max-h-48 space-y-1 overflow-y-auto">
          {history.length === 0 && <p className="text-sm text-slate-500">Ei dataa viimeisen {HISTORY_DAYS} päivän ajalta.</p>}
          {history.map((entry) => (
            <div key={entry._id} className="flex justify-between text-sm">
              <span className="text-slate-400">{formatDate(entry.date)}</span>
              <span className="text-white">{entry.steps.toLocaleString('fi-FI')}</span>
            </div>
          ))}
        </div>
        <button onClick={startEdit} className="mt-3 w-full rounded-lg border border-white/10 py-1.5 text-xs text-emerald-400">
          ✏️ Muokkaa tätä päivää manuaalisesti
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={healthConnected ? openHistory : startEdit}
      className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition hover:border-white/20"
    >
      <div className="text-xs text-slate-400">👟 Askeleet</div>
      <div className="text-lg font-semibold text-white">{steps !== null ? steps.toLocaleString('fi-FI') : '—'}</div>
    </button>
  );
}
