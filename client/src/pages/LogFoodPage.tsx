import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { todayIso } from '../utils/dates';
import type { Food, FoodEntry } from '../types';

export function LogFoodPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [selected, setSelected] = useState<Food | null>(null);
  const [grams, setGrams] = useState(100);
  const [todayEntries, setTodayEntries] = useState<FoodEntry[]>([]);

  async function loadToday() {
    const today = todayIso();
    const res = await apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`);
    setTodayEntries(res.foodEntries);
  }

  useEffect(() => {
    loadToday();
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const handle = setTimeout(() => {
      apiFetch<{ foods: Food[] }>(`/foods/search?q=${encodeURIComponent(query)}`).then((res) =>
        setResults(res.foods)
      );
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  async function addEntry() {
    if (!selected || grams <= 0) return;
    await apiFetch('/food-entries', {
      method: 'POST',
      body: JSON.stringify({
        date: todayIso(),
        fineliId: selected.fineliId,
        name: selected.name,
        quantityGrams: grams,
        per100g: { kcal: selected.kcal, proteinG: selected.proteinG, carbsG: selected.carbsG, fatG: selected.fatG },
      }),
    });
    setSelected(null);
    setQuery('');
    setResults([]);
    setGrams(100);
    loadToday();
  }

  async function removeEntry(id: string) {
    await apiFetch(`/food-entries/${id}`, { method: 'DELETE' });
    loadToday();
  }

  const totalKcal = todayEntries.reduce((sum, e) => sum + (e.per100g.kcal * e.quantityGrams) / 100, 0);

  return (
    <Layout>
      <h1 className="mb-4 text-xl font-bold text-slate-900">Kirjaa ruoka</h1>

      {!selected && (
        <>
          <input
            type="text"
            placeholder="Hae ruokaa..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-2 w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <div className="space-y-1">
            {results.map((food) => (
              <button
                key={food._id}
                onClick={() => setSelected(food)}
                className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-left"
              >
                <div className="font-medium">{food.name}</div>
                <div className="text-xs text-slate-500">{Math.round(food.kcal)} kcal / 100g</div>
              </button>
            ))}
          </div>
        </>
      )}

      {selected && (
        <div className="rounded-xl border border-slate-200 p-3">
          <div className="mb-2 font-medium">{selected.name}</div>
          <div className="mb-3 flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={grams}
              onChange={(e) => setGrams(Number(e.target.value))}
              className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-center"
            />
            <span className="text-slate-500">g</span>
            <span className="ml-auto text-sm text-slate-500">
              {Math.round((selected.kcal * grams) / 100)} kcal
            </span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setSelected(null)} className="flex-1 rounded-lg border border-slate-300 py-2">
              Peruuta
            </button>
            <button onClick={addEntry} className="flex-1 rounded-lg bg-emerald-600 py-2 font-medium text-white">
              Lisää
            </button>
          </div>
        </div>
      )}

      <h2 className="mb-2 mt-6 font-semibold text-slate-900">Tänään ({Math.round(totalKcal)} kcal)</h2>
      <div className="space-y-1">
        {todayEntries.map((entry) => (
          <div key={entry._id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
            <div>
              <div className="text-sm font-medium">{entry.name}</div>
              <div className="text-xs text-slate-500">
                {entry.quantityGrams} g · {Math.round((entry.per100g.kcal * entry.quantityGrams) / 100)} kcal
              </div>
            </div>
            <button onClick={() => removeEntry(entry._id)} className="text-sm text-red-500">
              Poista
            </button>
          </div>
        ))}
      </div>
    </Layout>
  );
}
