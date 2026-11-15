import { useMemo, useState } from 'react';
import { parseDecimal } from '../utils/number';
import { SUPPLEMENT_REFERENCE, findSupplementInfo } from '../data/supplements';
import { findInteractionsForLoggedNames } from '../data/supplementInteractions';
import type { SupplementEntry } from '../types';

const CATEGORY_LABELS: Record<string, string> = {
  vitamin: '🍊 Vitamiinit',
  mineral: '⛰️ Kivennäisaineet',
  other: '💊 Muut',
};

const UNITS = ['µg', 'mg', 'g'] as const;

export function SupplementsCard({
  entries,
  streakDays,
  onAdd,
  onRemove,
}: {
  entries: SupplementEntry[];
  streakDays: number;
  onAdd: (name: string, amount: number, unit: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<'view' | 'add' | 'browse'>('view');
  const interactions = useMemo(() => findInteractionsForLoggedNames(entries.map((e) => e.name)), [entries]);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState('mg');
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function save() {
    const n = parseDecimal(amount);
    if (!name.trim() || !n || n <= 0 || !unit.trim() || saving) return;
    setSaving(true);
    try {
      await onAdd(name.trim(), n, unit.trim());
      setName('');
      setAmount('');
      setMode('view');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (removingId) return;
    setRemovingId(id);
    try {
      await onRemove(id);
    } finally {
      setRemovingId(null);
    }
  }

  if (mode === 'browse') {
    const byCategory = SUPPLEMENT_REFERENCE.reduce<Record<string, typeof SUPPLEMENT_REFERENCE>>((acc, s) => {
      (acc[s.category] ??= []).push(s);
      return acc;
    }, {});
    return (
      <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-medium text-ink-soft">📖 Tietoa hivenaineista</span>
          <button onClick={() => setMode('view')} className="text-xs text-ink-muted">
            Sulje
          </button>
        </div>
        <div className="max-h-80 space-y-4 overflow-y-auto pr-1">
          {Object.entries(byCategory).map(([category, items]) => (
            <div key={category}>
              <div className="mb-1.5 text-xs font-medium text-ink-muted">{CATEGORY_LABELS[category] ?? category}</div>
              <div className="space-y-2">
                {items.map((s) => (
                  <div key={s.name}>
                    <div className="text-sm font-medium text-ink">{s.name}</div>
                    <p className="text-xs text-ink-muted">{s.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-ink-faint">
          Yleistä tietoa, ei lääketieteellinen suositus tai yksilöllinen neuvo.
        </p>
      </div>
    );
  }

  if (mode === 'add') {
    return (
      <div className="rounded-2xl border border-terracotta/40 bg-sand-50 p-4">
        <div className="mb-2 text-xs text-ink-muted">💊 Lisää lisäravinne</div>
        <input
          list="supplement-names"
          type="text"
          placeholder="Nimi (esim. D-vitamiini)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mb-2 w-full rounded-lg border border-sand-200 bg-sand-50 px-2.5 py-1.5 text-sm text-ink outline-none focus:border-terracotta/60"
        />
        <datalist id="supplement-names">
          {SUPPLEMENT_REFERENCE.map((s) => (
            <option key={s.name} value={s.name} />
          ))}
        </datalist>
        <div className="mb-3 flex items-center gap-1.5">
          <input
            type="text"
            inputMode="decimal"
            placeholder="määrä"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1.5 text-center text-sm text-ink outline-none focus:border-terracotta/60"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1.5 text-center text-sm text-ink outline-none focus:border-terracotta/60"
          >
            {UNITS.map((u) => (
              <option key={u} value={u} className="bg-white">
                {u}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setMode('view')}
            className="flex-1 rounded-lg border border-sand-200 py-1.5 text-sm text-ink-soft"
          >
            Peruuta
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="flex-1 rounded-lg bg-terracotta py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? '...' : 'Lisää'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs text-ink-muted">
          💊 Lisäravinteet tänään
          {streakDays > 0 && (
            <span className="ml-1.5 text-amber-700">
              · 🔥 {streakDays} päivä{streakDays === 1 ? '' : 'ä'} putkeen
            </span>
          )}
        </span>
        <button onClick={() => setMode('browse')} className="-my-2 -mr-2 px-2 py-2 text-xs text-terracotta">
          Selaa tietoa
        </button>
      </div>
      {entries.length === 0 ? (
        <p className="mb-3 text-sm text-ink-faint">Ei kirjattu tänään.</p>
      ) : (
        <div className="mb-3 space-y-1.5">
          {entries.map((e) => {
            const info = findSupplementInfo(e.name);
            return (
              <div key={e._id} className="flex items-center justify-between rounded-lg bg-sand-50 px-2.5 py-1.5">
                <span className="text-sm text-ink">
                  {e.name}
                  <span className="ml-1.5 text-xs text-ink-muted">
                    {e.amount} {e.unit}
                  </span>
                  {info && <span className="ml-1 text-xs text-ink-faint">· {CATEGORY_LABELS[info.category]}</span>}
                </span>
                <button
                  onClick={() => remove(e._id)}
                  disabled={removingId === e._id}
                  className="text-xs text-red-600 disabled:opacity-50"
                >
                  {removingId === e._id ? '...' : 'Poista'}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {interactions.length > 0 && (
        <div className="mb-3 space-y-1.5">
          {interactions.map((i) => (
            <p key={`${i.a}-${i.b}`} className="rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs text-amber-700">
              ℹ️ {i.note}
            </p>
          ))}
        </div>
      )}
      <button
        onClick={() => setMode('add')}
        className="w-full rounded-lg border border-sand-200 py-1.5 text-sm font-medium text-terracotta"
      >
        + Lisää lisäravinne
      </button>
    </div>
  );
}
