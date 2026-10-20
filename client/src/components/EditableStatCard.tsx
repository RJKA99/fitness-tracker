import { useState } from 'react';

export function EditableStatCard({
  icon,
  label,
  value,
  unit,
  placeholder,
  onSave,
}: {
  icon: string;
  label: string;
  value: number | null;
  unit: string;
  placeholder: string;
  onSave: (value: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState(value !== null ? String(value) : '');
  const [saving, setSaving] = useState(false);

  function startEdit() {
    setInput(value !== null ? String(value) : '');
    setEditing(true);
  }

  async function save() {
    const n = Number(input);
    if (!n) return;
    setSaving(true);
    try {
      await onSave(n);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-white/5 p-4">
        <div className="mb-2 text-xs text-slate-400">
          {icon} {label}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            placeholder={placeholder}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-white outline-none focus:border-emerald-500/60"
          />
          <button
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-emerald-500 px-2 py-1 text-sm font-medium text-slate-950"
          >
            ✓
          </button>
          <button onClick={() => setEditing(false)} className="rounded-lg bg-white/10 px-2 py-1 text-sm text-slate-300">
            ✕
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={startEdit}
      className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition hover:border-white/20"
    >
      <div className="text-xs text-slate-400">
        {icon} {label}
      </div>
      <div className="text-lg font-semibold text-white">{value !== null ? `${value} ${unit}` : '—'}</div>
    </button>
  );
}
