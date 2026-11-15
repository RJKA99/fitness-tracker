import { useState } from 'react';
import { parseDecimal } from '../utils/number';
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
    const n = parseDecimal(input);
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
      <div className="rounded-2xl border border-terracotta/40 bg-sand-50 p-4">
        <div className="mb-2 text-xs text-ink-muted">⚖️ Paino</div>
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            // text + decimal keypad: iOS number inputs reject "72,5" from a
            // Finnish keyboard (see DecimalInput)
            type="text"
            inputMode="decimal"
            placeholder="kg"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="min-w-0 flex-1 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1 text-ink outline-none focus:border-terracotta/60"
          />
          <button onClick={save} disabled={saving} className="rounded-lg bg-terracotta px-2 py-1 text-sm font-medium text-white">
            ✓
          </button>
          <button onClick={() => setMode('history')} className="rounded-lg bg-sand-100 px-2 py-1 text-sm text-ink-soft">
            ✕
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'history') {
    return (
      <div className="col-span-2 rounded-2xl border border-sand-200 bg-sand-50 p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs text-ink-muted">⚖️ Painohistoria</span>
          <button onClick={() => setMode('view')} className="text-xs text-ink-muted">
            Sulje
          </button>
        </div>
        <div className="max-h-48 space-y-1 overflow-y-auto">
          {history.length === 0 && <p className="text-sm text-ink-faint">Ei dataa viimeisen {HISTORY_DAYS} päivän ajalta.</p>}
          {history.map((entry) => (
            <div key={entry._id} className="flex justify-between text-sm">
              <span className="text-ink-muted">{formatDate(entry.date)}</span>
              <span className="text-ink">{entry.weightKg} kg</span>
            </div>
          ))}
        </div>
        <button onClick={startEdit} className="mt-3 w-full rounded-lg border border-sand-200 py-1.5 text-xs text-terracotta">
          ✏️ Muokkaa tämän päivän painoa
        </button>
      </div>
    );
  }

  const isStale = date !== null && date !== todayIso();

  return (
    <button onClick={openHistory} className="rounded-2xl border border-sand-200 bg-sand-50 p-4 text-left transition hover:border-sand-300">
      <div className="text-xs text-ink-muted">⚖️ Paino{isStale && date ? ` · ${formatDate(date)}` : ''}</div>
      <div className="text-lg font-semibold text-ink">{weightKg !== null ? `${weightKg} kg` : '—'}</div>
    </button>
  );
}
