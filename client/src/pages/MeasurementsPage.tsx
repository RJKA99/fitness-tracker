import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { todayIso } from '../utils/dates';
import type { StepEntry, WeightEntry } from '../types';

export function MeasurementsPage() {
  const [weightKg, setWeightKg] = useState('');
  const [steps, setSteps] = useState('');
  const [savedWeight, setSavedWeight] = useState<WeightEntry | null>(null);
  const [savedSteps, setSavedSteps] = useState<StepEntry | null>(null);

  useEffect(() => {
    const today = todayIso();
    apiFetch<{ weightEntries: WeightEntry[] }>(`/weight-entries?from=${today}&to=${today}`).then((res) => {
      const entry = res.weightEntries[0] ?? null;
      setSavedWeight(entry);
      if (entry) setWeightKg(String(entry.weightKg));
    });
    apiFetch<{ stepEntries: StepEntry[] }>(`/step-entries?from=${today}&to=${today}`).then((res) => {
      const entry = res.stepEntries[0] ?? null;
      setSavedSteps(entry);
      if (entry) setSteps(String(entry.steps));
    });
  }, []);

  async function saveWeight() {
    const value = Number(weightKg);
    if (!value) return;
    const res = await apiFetch<{ weightEntry: WeightEntry }>('/weight-entries', {
      method: 'PUT',
      body: JSON.stringify({ date: todayIso(), weightKg: value }),
    });
    setSavedWeight(res.weightEntry);
  }

  async function saveSteps() {
    const value = Number(steps);
    if (!value) return;
    const res = await apiFetch<{ stepEntry: StepEntry }>('/step-entries', {
      method: 'PUT',
      body: JSON.stringify({ date: todayIso(), steps: value }),
    });
    setSavedSteps(res.stepEntry);
  }

  return (
    <Layout>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Mittaukset</h1>

      <div className="mb-4 rounded-xl border border-slate-200 p-3">
        <div className="mb-2 font-medium">Paino tänään</div>
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="decimal"
            placeholder="kg"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
          />
          <button onClick={saveWeight} className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white">
            Tallenna
          </button>
        </div>
        {savedWeight && <p className="mt-1 text-xs text-slate-500">Tallennettu: {savedWeight.weightKg} kg</p>}
      </div>

      <div className="rounded-xl border border-slate-200 p-3">
        <div className="mb-2 font-medium">Askeleet tänään</div>
        <div className="flex gap-2">
          <input
            type="number"
            inputMode="numeric"
            placeholder="askeleet"
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
          />
          <button onClick={saveSteps} className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white">
            Tallenna
          </button>
        </div>
        {savedSteps && <p className="mt-1 text-xs text-slate-500">Tallennettu: {savedSteps.steps} askelta</p>}
      </div>
    </Layout>
  );
}
