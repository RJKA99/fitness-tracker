import { useState } from 'react';
import { apiFetch } from '../api/client';
import { formatDate, todayIso } from '../utils/dates';
import type { WeightEntry } from '../types';

const HISTORY_DAYS = 30;

export function WeightCard({
  weightKg,
  date,
  onSave,
}: {
  weightKg: number | null;
  date: string | null;
  onSave: (value: number) => Promise<void>;
}) {
  const [mode, setMode] = useState<'view' | 'history' | 'edit'>('view');
  const [history, setHistory] = useState<WeightEntry[]>([]);
  const [input, setInput] = useState(weightKg !== null ? String(weightKg) : '');
  const [saving, setSaving] = useState(false);

  async function openHistory() {
    const to = todayIso();
    const from = new Date();
    from.setDate(from.getDate() - (HISTORY_DAYS - 1));
    const res = await apiFetch<{ weightEntries: WeightEntry[] }>(
      `/weight-entries?from=${from.toISOString().slice(0, 10)}&to=${to}`
    );
    setHistory(res.weightEntries);
    setMode('history');
  }

  function startEdit() {
    setInput(weightKg !== null ? String(weightKg) : '');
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
        <div className="mb-2 text-xs text-slate-400">⚖️ Paino</div>
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            placeholder="kg"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none focus:border-emerald-500/60"
          />
          <button onClick={save} disabled={saving} className="rounded-lg bg-emerald-500 px-2 py-1 text-sm font-medium text-slate-950">
            ✓
          </button>
          <button onClick={() => setMode('history')} className="rounded-lg bg-white/10 px-2 py-1 text-sm text-slate-300">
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
          <span className="text-xs text-slate-400">⚖️ Painohistoria</span>
          <button onClick={() => setMode('view')} className="text-xs text-slate-400">
            Sulje
          </button>
        </div>
        <div className="max-h-48 space-y-1 overflow-y-auto">
          {history.length === 0 && <p className="text-sm text-slate-500">Ei dataa viimeisen {HISTORY_DAYS} päivän ajalta.</p>}
          {history.map((entry) => (
            <div key={entry._id} className="flex justify-between text-sm">
              <span className="text-slate-400">{formatDate(entry.date)}</span>
              <span className="text-white">{entry.weightKg} kg</span>
            </div>
          ))}
        </div>
        <button onClick={startEdit} className="mt-3 w-full rounded-lg border border-white/10 py-1.5 text-xs text-emerald-400">
          ✏️ Muokkaa tämän päivän painoa
        </button>
      </div>
    );
  }

  const isStale = date !== null && date !== todayIso();

  return (
    <button onClick={openHistory} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition hover:border-white/20">
      <div className="text-xs text-slate-400">⚖️ Paino{isStale && date ? ` · ${formatDate(date)}` : ''}</div>
      <div className="text-lg font-semibold text-white">{weightKg !== null ? `${weightKg} kg` : '—'}</div>
    </button>
  );
}
