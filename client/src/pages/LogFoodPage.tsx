import { lazy, Suspense, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { Layout } from '../components/Layout';
import { useRefetchOnForeground } from '../hooks/useRefetchOnForeground';
import { todayIso } from '../utils/dates';
import type { Food, FoodEntry, MealTemplate, MealTemplateItem } from '../types';

// A basket item is persisted as a real FoodEntry the moment it's added (see
// addToBasket/applyTemplate) so closing the app mid-meal doesn't lose
// anything already added — only the as-yet-untyped meal name/grouping can
// be lost, not the food log entries themselves.
type BasketItem = MealTemplateItem & { entryId: string };

// Pulls in @zxing/browser's barcode-decoding bundle (~500kB) — only worth
// loading when the user actually opens the scanner, not on every page load.
const BarcodeScanner = lazy(() => import('../components/BarcodeScanner').then((m) => ({ default: m.BarcodeScanner })));

const inputClass =
  'w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white placeholder-slate-500 outline-none focus:border-emerald-500/60';

// A logged entry's name/grams is clickable to fix a mistyped quantity
// in-place instead of having to delete and re-add it from scratch.
function FoodEntryRow({
  entry,
  wrapped,
  removing,
  onUpdateQuantity,
  onRemove,
}: {
  entry: FoodEntry;
  wrapped: boolean;
  removing: boolean;
  onUpdateQuantity: (id: string, quantityGrams: number) => Promise<void>;
  onRemove: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState(String(entry.quantityGrams));
  const [saving, setSaving] = useState(false);

  async function save() {
    const n = Number(input);
    if (!n || n <= 0) return;
    setSaving(true);
    try {
      await onUpdateQuantity(entry._id, n);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  const rowClass = wrapped
    ? 'flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5'
    : 'flex items-center justify-between pl-1';

  if (editing) {
    return (
      <div className={rowClass}>
        <span className="text-sm text-slate-200">{entry.name}</span>
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center text-sm text-white outline-none focus:border-emerald-500/60"
          />
          <span className="text-xs text-slate-500">g</span>
          <button onClick={save} disabled={saving} className="rounded-lg bg-emerald-500 px-2 py-1 text-xs font-medium text-slate-950">
            ✓
          </button>
          <button onClick={() => setEditing(false)} className="rounded-lg bg-white/10 px-2 py-1 text-xs text-slate-300">
            ✕
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={rowClass}>
      <button
        onClick={() => {
          setInput(String(entry.quantityGrams));
          setEditing(true);
        }}
        className="text-left"
      >
        <div className={wrapped ? 'text-sm font-medium text-white' : 'text-sm text-slate-200'}>{entry.name}</div>
        <div className="text-xs text-slate-400">
          {entry.quantityGrams} g · {Math.round((entry.per100g.kcal * entry.quantityGrams) / 100)} kcal
        </div>
      </button>
      <button onClick={() => onRemove(entry._id)} disabled={removing} className="text-sm text-red-400 disabled:opacity-50">
        {removing ? '...' : 'Poista'}
      </button>
    </div>
  );
}

export function LogFoodPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [favorites, setFavorites] = useState<Food[]>([]);
  const [selected, setSelected] = useState<Food | null>(null);
  const [grams, setGrams] = useState(100);
  const [todayEntries, setTodayEntries] = useState<FoodEntry[]>([]);

  const [templates, setTemplates] = useState<MealTemplate[]>([]);
  const [basket, setBasket] = useState<BasketItem[]>([]);
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);
  const [mealName, setMealName] = useState('');
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [savingBasket, setSavingBasket] = useState(false);
  const [basketSaved, setBasketSaved] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [manualBarcode, setManualBarcode] = useState<string | null>(null);
  const [manualFoodForm, setManualFoodForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [manualCarbs, setManualCarbs] = useState('');
  const [manualFat, setManualFat] = useState('');
  const [creatingFood, setCreatingFood] = useState(false);
  const [togglingFavorite, setTogglingFavorite] = useState(false);
  const [addingToBasket, setAddingToBasket] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const idle = !selected && !scanning && manualBarcode === null && !manualFoodForm;

  async function loadToday() {
    const today = todayIso();
    const res = await apiFetch<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`);
    setTodayEntries(res.foodEntries);
  }

  function loadFavorites() {
    apiFetch<{ foods: Food[] }>('/foods/favorites').then((res) => setFavorites(res.foods));
  }

  function loadTemplates() {
    apiFetch<{ templates: MealTemplate[] }>('/meal-templates').then((res) => setTemplates(res.templates));
  }

  useEffect(() => {
    loadToday();
    loadFavorites();
    loadTemplates();
  }, []);

  // Catches food logged from elsewhere while this tab was backgrounded —
  // see useRefetchOnForeground for why that can otherwise go unnoticed.
  useRefetchOnForeground(loadToday);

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

  async function lookupBarcode(code: string) {
    setScanError(null);
    try {
      const res = await apiFetch<{ food: Food }>(`/foods/barcode/${code}`);
      setSelected(res.food);
      setManualBarcode(null);
    } catch (err) {
      setScanError(err instanceof ApiError && err.status === 404 ? 'Tuotetta ei löytynyt viivakoodilla' : 'Haku epäonnistui');
    }
  }

  async function handleBarcodeDetected(code: string) {
    setScanning(false);
    await lookupBarcode(code);
  }

  async function createManualFood() {
    if (!manualName.trim() || creatingFood) return;
    setCreatingFood(true);
    try {
      const kcal = Number(manualKcal);
      const proteinG = Number(manualProtein);
      const carbsG = Number(manualCarbs);
      const fatG = Number(manualFat);
      const res = await apiFetch<{ food: Food }>('/foods', {
        method: 'POST',
        body: JSON.stringify({ name: manualName.trim(), kcal, proteinG, carbsG, fatG }),
      });
      setSelected(res.food);
      setManualFoodForm(false);
      setManualName('');
      setManualKcal('');
      setManualProtein('');
      setManualCarbs('');
      setManualFat('');
    } finally {
      setCreatingFood(false);
    }
  }

  async function toggleFavorite() {
    if (!selected || togglingFavorite) return;
    setTogglingFavorite(true);
    try {
      const res = await apiFetch<{ food: Food }>(`/foods/${selected._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isFavorite: !selected.isFavorite }),
      });
      setSelected(res.food);
      loadFavorites();
    } finally {
      setTogglingFavorite(false);
    }
  }

  async function createFoodEntry(item: MealTemplateItem): Promise<BasketItem> {
    const res = await apiFetch<{ foodEntry: FoodEntry }>('/food-entries', {
      method: 'POST',
      body: JSON.stringify({
        date: todayIso(),
        source: item.source,
        sourceId: item.sourceId,
        name: item.name,
        quantityGrams: item.quantityGrams,
        per100g: item.per100g,
      }),
    });
    return { ...item, entryId: res.foodEntry._id };
  }

  // Persists the entry immediately — it's already a real, visible food log
  // entry as soon as it's in the basket, not just when the whole basket is
  // named and saved.
  async function addToBasket() {
    if (!selected || grams <= 0 || addingToBasket) return;
    setAddingToBasket(true);
    try {
      const item = await createFoodEntry({
        source: selected.source,
        sourceId: selected.sourceId,
        name: selected.name,
        quantityGrams: grams,
        per100g: { kcal: selected.kcal, proteinG: selected.proteinG, carbsG: selected.carbsG, fatG: selected.fatG },
      });
      setBasket((prev) => [...prev, item]);
      setSelected(null);
      setQuery('');
      setResults([]);
      setGrams(100);
      loadToday();
    } finally {
      setAddingToBasket(false);
    }
  }

  async function removeFromBasket(idx: number) {
    const item = basket[idx];
    if (removingId) return;
    setRemovingId(item.entryId);
    setBasket((prev) => prev.filter((_, i) => i !== idx));
    try {
      await apiFetch(`/food-entries/${item.entryId}`, { method: 'DELETE' });
      loadToday();
    } finally {
      setRemovingId(null);
    }
  }

  // Discards the whole in-progress basket, deleting the already-persisted
  // entries behind it too — "Tyhjennä" means throw it away, not just hide it.
  async function clearBasket() {
    const ids = basket.map((item) => item.entryId);
    resetBasketState();
    await Promise.all(ids.map((id) => apiFetch(`/food-entries/${id}`, { method: 'DELETE' })));
    loadToday();
  }

  function resetBasketState() {
    setBasket([]);
    setMealName('');
    setAppliedTemplateId(null);
    setSaveAsTemplate(false);
  }

  async function applyTemplate(template: MealTemplate) {
    setMealName(template.name);
    setAppliedTemplateId(template._id);
    setSaveAsTemplate(false);
    const items = await Promise.all(template.items.map((item) => createFoodEntry(item)));
    setBasket(items);
    loadToday();
  }

  // The food entries themselves are already saved (see addToBasket /
  // applyTemplate) — finalizing only needs to tag them with the meal
  // name/template so they group together on the day's list.
  async function saveBasket() {
    if (basket.length === 0) return;
    setSavingBasket(true);
    try {
      const name = mealName.trim();
      let mealTemplateId = name ? appliedTemplateId ?? undefined : undefined;
      if (saveAsTemplate && name) {
        const res = await apiFetch<{ template: MealTemplate }>('/meal-templates', {
          method: 'POST',
          body: JSON.stringify({ name, items: basket.map(({ entryId: _entryId, ...item }) => item) }),
        });
        mealTemplateId = res.template._id;
        loadTemplates();
      }
      if (name) {
        await Promise.all(
          basket.map((item) =>
            apiFetch(`/food-entries/${item.entryId}`, {
              method: 'PATCH',
              body: JSON.stringify({ mealName: name, mealTemplateId }),
            })
          )
        );
      }
      resetBasketState();
      setBasketSaved(true);
      setTimeout(() => setBasketSaved(false), 2000);
      loadToday();
    } finally {
      setSavingBasket(false);
    }
  }

  async function removeEntry(id: string) {
    if (removingId) return;
    setRemovingId(id);
    try {
      await apiFetch(`/food-entries/${id}`, { method: 'DELETE' });
      loadToday();
    } finally {
      setRemovingId(null);
    }
  }

  async function updateEntryQuantity(id: string, quantityGrams: number) {
    await apiFetch(`/food-entries/${id}`, { method: 'PATCH', body: JSON.stringify({ quantityGrams }) });
    loadToday();
  }

  const totalKcal = todayEntries.reduce((sum, e) => sum + (e.per100g.kcal * e.quantityGrams) / 100, 0);
  const basketKcal = basket.reduce((sum, i) => sum + (i.per100g.kcal * i.quantityGrams) / 100, 0);

  const todayGroups: { label: string | null; entries: FoodEntry[] }[] = [];
  const groupByName = new Map<string, { label: string | null; entries: FoodEntry[] }>();
  for (const entry of todayEntries) {
    if (entry.mealName) {
      let group = groupByName.get(entry.mealName);
      if (!group) {
        group = { label: entry.mealName, entries: [] };
        groupByName.set(entry.mealName, group);
        todayGroups.push(group);
      }
      group.entries.push(entry);
    } else {
      todayGroups.push({ label: null, entries: [entry] });
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-white">
        <span>🍽️</span> Kirjaa ruoka
      </h1>

      {scanning && (
        <Suspense fallback={<p className="text-sm text-slate-400">Ladataan skanneria...</p>}>
          <BarcodeScanner onDetected={handleBarcodeDetected} onClose={() => setScanning(false)} />
        </Suspense>
      )}

      {manualBarcode !== null && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <label className="mb-1 block text-xs font-medium text-slate-400">EAN-koodi</label>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              value={manualBarcode}
              onChange={(e) => setManualBarcode(e.target.value)}
              className={inputClass}
            />
            <button
              onClick={() => lookupBarcode(manualBarcode.trim())}
              className="shrink-0 rounded-lg bg-emerald-500 px-4 text-sm font-medium text-slate-950"
            >
              Hae
            </button>
          </div>
          {scanError && <p className="mt-2 text-sm text-red-400">{scanError}</p>}
          <button
            onClick={() => {
              setManualBarcode(null);
              setScanError(null);
            }}
            className="mt-2 w-full rounded-lg border border-white/10 py-1.5 text-sm text-slate-300"
          >
            Peruuta
          </button>
        </div>
      )}

      {manualFoodForm && (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-white/5 p-3">
          <input
            type="text"
            placeholder="Nimi"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            className={inputClass}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              inputMode="decimal"
              placeholder="kcal / 100g"
              value={manualKcal}
              onChange={(e) => setManualKcal(e.target.value)}
              className={inputClass}
            />
            <input
              type="number"
              inputMode="decimal"
              placeholder="proteiini g"
              value={manualProtein}
              onChange={(e) => setManualProtein(e.target.value)}
              className={inputClass}
            />
            <input
              type="number"
              inputMode="decimal"
              placeholder="hiilihydraatti g"
              value={manualCarbs}
              onChange={(e) => setManualCarbs(e.target.value)}
              className={inputClass}
            />
            <input
              type="number"
              inputMode="decimal"
              placeholder="rasva g"
              value={manualFat}
              onChange={(e) => setManualFat(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setManualFoodForm(false)}
              className="flex-1 rounded-lg border border-white/10 py-2 text-sm text-slate-300"
            >
              Peruuta
            </button>
            <button
              onClick={createManualFood}
              disabled={creatingFood}
              className="flex-1 rounded-lg bg-emerald-500 py-2 text-sm font-medium text-slate-950 disabled:opacity-50"
            >
              {creatingFood ? '...' : 'Lisää'}
            </button>
          </div>
        </div>
      )}

      {idle && (
        <>
          <div className="mb-2 flex gap-2">
            <input
              type="text"
              placeholder="Hae ruokaa..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-white placeholder-slate-500 outline-none focus:border-emerald-500/60"
            />
            <button
              onClick={() => {
                setScanError(null);
                setScanning(true);
              }}
              className="shrink-0 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-white transition hover:border-white/20"
            >
              📷
            </button>
          </div>
          <div className="mb-3 flex gap-4 text-xs">
            <button onClick={() => setManualBarcode('')} className="text-emerald-400">
              Syötä EAN käsin
            </button>
            <button onClick={() => setManualFoodForm(true)} className="text-emerald-400">
              + Lisää ruoka-aine käsin
            </button>
          </div>
          {scanError && <p className="mb-2 text-sm text-red-400">{scanError}</p>}

          {query.trim() === '' && templates.length > 0 && (
            <>
              <h2 className="mb-1.5 text-sm font-medium text-slate-300">⭐ Annokset</h2>
              <div className="mb-3 flex flex-wrap gap-2">
                {templates.map((t) => (
                  <button
                    key={t._id}
                    onClick={() => applyTemplate(t)}
                    className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white transition hover:border-white/20"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </>
          )}

          {query.trim() === '' && favorites.length > 0 && (
            <>
              <h2 className="mb-1.5 text-sm font-medium text-slate-300">⭐ Pikavalinnat</h2>
              <div className="mb-3 space-y-1.5">
                {favorites.map((food) => (
                  <button
                    key={food._id}
                    onClick={() => setSelected(food)}
                    className="block w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition hover:border-white/20"
                  >
                    <div className="font-medium text-white">{food.name}</div>
                    <div className="text-xs text-slate-400">{Math.round(food.kcal)} kcal / 100g</div>
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="space-y-1.5">
            {results.map((food) => (
              <button
                key={food._id}
                onClick={() => setSelected(food)}
                className="block w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition hover:border-white/20"
              >
                <div className="font-medium text-white">{food.name}</div>
                <div className="text-xs text-slate-400">{Math.round(food.kcal)} kcal / 100g</div>
              </button>
            ))}
          </div>
        </>
      )}

      {selected && (
        <div className="rounded-2xl border border-emerald-500/40 bg-white/5 p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-medium text-white">{selected.name}</span>
            <button onClick={toggleFavorite} disabled={togglingFavorite} className="text-lg disabled:opacity-50">
              {selected.isFavorite ? '⭐' : '☆'}
            </button>
          </div>
          <div className="mb-4 flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              value={grams}
              onChange={(e) => setGrams(Number(e.target.value))}
              className="w-24 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-center text-white outline-none focus:border-emerald-500/60"
            />
            <span className="text-slate-400">g</span>
            <span className="ml-auto text-sm text-slate-400">{Math.round((selected.kcal * grams) / 100)} kcal</span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setSelected(null)}
              className="flex-1 rounded-xl border border-white/10 py-2 text-slate-300"
            >
              Peruuta
            </button>
            <button
              onClick={addToBasket}
              disabled={addingToBasket}
              className="flex-1 rounded-xl bg-emerald-500 py-2 font-medium text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {addingToBasket ? '...' : 'Lisää annokseen'}
            </button>
          </div>
        </div>
      )}

      {basket.length > 0 && (
        <div className="mt-4 rounded-2xl border border-emerald-500/40 bg-white/5 p-4">
          <input
            type="text"
            placeholder="Annoksen nimi (esim. Aamupala)"
            value={mealName}
            onChange={(e) => setMealName(e.target.value)}
            className={`mb-3 ${inputClass}`}
          />
          <div className="mb-3 space-y-1.5">
            {basket.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"
              >
                <div>
                  <div className="text-sm font-medium text-white">{item.name}</div>
                  <div className="text-xs text-slate-400">
                    {item.quantityGrams} g · {Math.round((item.per100g.kcal * item.quantityGrams) / 100)} kcal
                  </div>
                </div>
                <button
                  onClick={() => removeFromBasket(idx)}
                  disabled={removingId === item.entryId}
                  className="text-sm text-red-400 disabled:opacity-50"
                >
                  {removingId === item.entryId ? '...' : 'Poista'}
                </button>
              </div>
            ))}
          </div>
          <label
            className={`mb-3 flex items-center gap-2 text-sm ${mealName.trim() ? 'text-slate-300' : 'text-slate-500'}`}
          >
            <input
              type="checkbox"
              checked={saveAsTemplate}
              disabled={!mealName.trim()}
              onChange={(e) => setSaveAsTemplate(e.target.checked)}
              className="h-4 w-4 rounded border-white/10 bg-white/5"
            />
            Tallenna myös pikavalinnaksi
          </label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-400">{Math.round(basketKcal)} kcal yhteensä</span>
            <div className="ml-auto flex gap-2">
              <button onClick={clearBasket} className="rounded-xl border border-white/10 px-4 py-2 text-sm text-slate-300">
                Tyhjennä
              </button>
              <button
                onClick={saveBasket}
                disabled={savingBasket}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {savingBasket ? '...' : 'Tallenna annoksena'}
              </button>
            </div>
          </div>
          {basketSaved && <p className="mt-2 text-center text-sm text-emerald-400">Tallennettu!</p>}
        </div>
      )}

      <h2 className="mb-2 mt-6 font-semibold text-white">Tänään ({Math.round(totalKcal)} kcal)</h2>
      <div className="space-y-1.5">
        {todayGroups.map((group, groupIdx) =>
          group.label ? (
            <div key={`g-${groupIdx}`} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-emerald-400">{group.label}</span>
                <span className="text-xs text-slate-400">
                  {Math.round(
                    group.entries.reduce((sum, e) => sum + (e.per100g.kcal * e.quantityGrams) / 100, 0)
                  )}{' '}
                  kcal
                </span>
              </div>
              <div className="space-y-1">
                {group.entries.map((entry) => (
                  <FoodEntryRow
                    key={entry._id}
                    entry={entry}
                    wrapped={false}
                    removing={removingId === entry._id}
                    onUpdateQuantity={updateEntryQuantity}
                    onRemove={removeEntry}
                  />
                ))}
              </div>
            </div>
          ) : (
            group.entries.map((entry) => (
              <FoodEntryRow
                key={entry._id}
                entry={entry}
                wrapped={true}
                removing={removingId === entry._id}
                onUpdateQuantity={updateEntryQuantity}
                onRemove={removeEntry}
              />
            ))
          )
        )}
      </div>
    </Layout>
  );
}
