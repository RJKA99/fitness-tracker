import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { cachedGet } from '../api/cache';
import { DecimalInput } from '../components/DecimalInput';
import { parseDecimal } from '../utils/number';
import { Layout } from '../components/Layout';
import { useRefetchOnForeground } from '../hooks/useRefetchOnForeground';
import { todayIso } from '../utils/dates';
import { resizeImageToJpegBase64 } from '../utils/image';
import { isLikelyBrokenStandaloneSpeech, startListening, type VoiceSession } from '../utils/speech';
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
  'w-full rounded-lg border border-sand-200 bg-sand-50 px-3 py-2 text-ink placeholder-ink-faint outline-none focus:border-terracotta/60';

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
  // First tap arms the delete ("Varmasti?"), second tap within 3 s deletes —
  // guards against mis-taps without a blocking dialog on every removal.
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  useEffect(() => {
    if (!confirmingRemove) return;
    const t = setTimeout(() => setConfirmingRemove(false), 3000);
    return () => clearTimeout(t);
  }, [confirmingRemove]);
  const [saving, setSaving] = useState(false);

  async function save() {
    const n = parseDecimal(input);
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
    ? 'flex items-center justify-between rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5'
    : 'flex items-center justify-between pl-1';

  if (editing) {
    return (
      <div className={rowClass}>
        <span className="text-sm text-ink">{entry.name}</span>
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            type="text"
            inputMode="decimal"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="w-16 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1 text-center text-sm text-ink outline-none focus:border-terracotta/60"
          />
          <span className="text-xs text-ink-faint">g</span>
          <button onClick={save} disabled={saving} className="rounded-lg bg-terracotta px-2 py-1 text-xs font-medium text-white">
            ✓
          </button>
          <button onClick={() => setEditing(false)} className="rounded-lg bg-sand-100 px-2 py-1 text-xs text-ink-soft">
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
        className="min-w-0 text-left"
      >
        <div className={wrapped ? 'text-sm font-medium text-ink' : 'text-sm text-ink'}>{entry.name}</div>
        <div className="text-xs text-ink-muted">
          {entry.quantityGrams} g · {Math.round((entry.per100g.kcal * entry.quantityGrams) / 100)} kcal
        </div>
      </button>
      <button
        onClick={() => (confirmingRemove ? onRemove(entry._id) : setConfirmingRemove(true))}
        disabled={removing}
        className={`-my-2 -mr-2 shrink-0 px-3 py-2 text-sm disabled:opacity-50 ${
          confirmingRemove ? 'font-medium text-red-700' : 'text-red-600'
        }`}
      >
        {removing ? '...' : confirmingRemove ? 'Varmasti?' : 'Poista'}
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
  const [manualUnitLabel, setManualUnitLabel] = useState('');
  const [manualUnitWeight, setManualUnitWeight] = useState('');
  const [creatingFood, setCreatingFood] = useState(false);
  const [togglingFavorite, setTogglingFavorite] = useState(false);
  const [addingToBasket, setAddingToBasket] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const [estimatingPhoto, setEstimatingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  // Kept around after the first estimate so "tarkenna" can re-run the same
  // photo through the AI with the user's clarification, instead of asking
  // them to take the picture again.
  const [lastPhotoBase64, setLastPhotoBase64] = useState<string | null>(null);
  const [showClarifyForm, setShowClarifyForm] = useState(false);
  const [clarifyInput, setClarifyInput] = useState('');
  const [refiningEstimate, setRefiningEstimate] = useState(false);
  // Optional clarification typed *before* taking the photo — folded into
  // the one initial estimate call instead of needing a separate refine
  // round-trip afterward, when the user already knows what it is.
  const [showPhotoForm, setShowPhotoForm] = useState(false);
  const [preClarifyInput, setPreClarifyInput] = useState('');

  const [listening, setListening] = useState(false);
  const [parsingVoice, setParsingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceSummary, setVoiceSummary] = useState<string | null>(null);
  const voiceSessionRef = useRef<VoiceSession | null>(null);
  const manualVoiceStopRef = useRef(false);

  // "Log by piece" — only relevant for foods with unitWeightG set (see
  // toggleQuantityMode below). unitCount is kept separate from `grams` so
  // switching back to unit mode doesn't lose the last-entered piece count.
  const [quantityMode, setQuantityMode] = useState<'grams' | 'units'>('grams');
  const [unitCount, setUnitCount] = useState(1);
  const [editingUnitWeight, setEditingUnitWeight] = useState(false);
  const [unitWeightInput, setUnitWeightInput] = useState('');
  const [unitLabelInput, setUnitLabelInput] = useState('');
  const [savingUnitWeight, setSavingUnitWeight] = useState(false);

  const idle = !selected && !scanning && manualBarcode === null && !manualFoodForm;

  // Re-initialize the quantity entry whenever a *different* food becomes
  // selected — defaults to "1 kpl" when the food has a unit weight, grams
  // otherwise. Keyed on _id (not the whole object) so it doesn't re-fire
  // when e.g. toggleFavorite or saveUnitWeight replace `selected` with an
  // updated copy of the same food.
  useEffect(() => {
    setEditingUnitWeight(false);
    if (selected?.unitWeightG) {
      setQuantityMode('units');
      setUnitCount(1);
      setGrams(Math.round(selected.unitWeightG));
    } else {
      setQuantityMode('grams');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?._id]);

  async function loadToday() {
    const today = todayIso();
    await cachedGet<{ foodEntries: FoodEntry[] }>(`/food-entries?from=${today}&to=${today}`, (res) =>
      setTodayEntries(res.foodEntries)
    );
  }

  function loadFavorites() {
    cachedGet<{ foods: Food[] }>('/foods/favorites', (res) => setFavorites(res.foods));
  }

  function loadTemplates() {
    cachedGet<{ templates: MealTemplate[] }>('/meal-templates', (res) => setTemplates(res.templates));
  }

  useLayoutEffect(() => {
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

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same file be picked again later
    if (!file || estimatingPhoto) return;
    const clarification = preClarifyInput.trim();
    setEstimatingPhoto(true);
    setPhotoError(null);
    setShowClarifyForm(false);
    setClarifyInput('');
    setShowPhotoForm(false);
    setPreClarifyInput('');
    try {
      const imageBase64 = await resizeImageToJpegBase64(file);
      setLastPhotoBase64(imageBase64);
      const res = await apiFetch<{ food: Food; estimatedGrams: number }>('/ai/estimate-food', {
        method: 'POST',
        body: JSON.stringify({ imageBase64, mediaType: 'image/jpeg', ...(clarification ? { clarification } : {}) }),
      });
      setSelected(res.food);
      setGrams(res.estimatedGrams);
    } catch (err) {
      setPhotoError(err instanceof ApiError ? err.message : 'Kuva-arvio epäonnistui');
    } finally {
      setEstimatingPhoto(false);
    }
  }

  // Re-runs the same photo through the AI with the user's own description
  // of what it specifically is (e.g. "Valio vadelmajogurtti") — lets a
  // generic guess like "jogurtti" become an accurate one without having to
  // take a new picture. Replaces `selected` with the refined estimate; the
  // original generic Food doc is just left unused, same as any discarded
  // estimate.
  async function refineEstimate() {
    if (!lastPhotoBase64 || !clarifyInput.trim() || refiningEstimate) return;
    setRefiningEstimate(true);
    setPhotoError(null);
    try {
      const res = await apiFetch<{ food: Food; estimatedGrams: number }>('/ai/estimate-food', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: lastPhotoBase64,
          mediaType: 'image/jpeg',
          clarification: clarifyInput.trim(),
        }),
      });
      setSelected(res.food);
      setGrams(res.estimatedGrams);
      setShowClarifyForm(false);
      setClarifyInput('');
    } catch (err) {
      setPhotoError(err instanceof ApiError ? err.message : 'Tarkennus epäonnistui');
    } finally {
      setRefiningEstimate(false);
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
      const kcal = parseDecimal(manualKcal);
      const proteinG = parseDecimal(manualProtein);
      const carbsG = parseDecimal(manualCarbs);
      const fatG = parseDecimal(manualFat);
      const unitWeightG = manualUnitWeight.trim() ? parseDecimal(manualUnitWeight) : undefined;
      const unitLabel = manualUnitLabel.trim() || undefined;
      const res = await apiFetch<{ food: Food }>('/foods', {
        method: 'POST',
        body: JSON.stringify({
          name: manualName.trim(),
          kcal,
          proteinG,
          carbsG,
          fatG,
          ...(unitWeightG && unitLabel ? { unitWeightG, unitLabel } : {}),
        }),
      });
      setSelected(res.food);
      setManualFoodForm(false);
      setManualName('');
      setManualKcal('');
      setManualProtein('');
      setManualCarbs('');
      setManualFat('');
      setManualUnitLabel('');
      setManualUnitWeight('');
    } finally {
      setCreatingFood(false);
    }
  }

  async function saveUnitWeight() {
    if (!selected || savingUnitWeight) return;
    const weight = parseDecimal(unitWeightInput);
    if (!weight || weight <= 0 || !unitLabelInput.trim()) return;
    setSavingUnitWeight(true);
    try {
      const res = await apiFetch<{ food: Food }>(`/foods/${selected._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ unitWeightG: weight, unitLabel: unitLabelInput.trim() }),
      });
      setSelected(res.food);
      setQuantityMode('units');
      setUnitCount(1);
      setGrams(Math.round(weight));
      setEditingUnitWeight(false);
    } finally {
      setSavingUnitWeight(false);
    }
  }

  function toggleQuantityMode(mode: 'grams' | 'units') {
    if (!selected?.unitWeightG) return;
    setQuantityMode(mode);
    if (mode === 'units') {
      const count = Math.max(1, Math.round(grams / selected.unitWeightG));
      setUnitCount(count);
      setGrams(Math.round(count * selected.unitWeightG));
    }
  }

  function updateUnitCount(count: number) {
    setUnitCount(count);
    if (selected?.unitWeightG) setGrams(Math.round(count * selected.unitWeightG));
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

  // Speaks what was eaten, lets AI split it into one or more items, and
  // drops them straight into the basket — like applyTemplate, this skips
  // the single-item review card on purpose since a spoken sentence often
  // describes more than one food at once ("kaksi munaa ja paahtoleipää").
  async function handleVoiceLog() {
    if (listening || parsingVoice) return;
    setVoiceError(null);
    setVoiceSummary(null);

    if (isLikelyBrokenStandaloneSpeech()) {
      setVoiceError(
        'Puhekirjaus ei toimi Koti-näytölle lisätyssä sovelluksessa — avaa tämä sivu Safarissa (älä käytä Koti-näytön kuvaketta) kokeillaksesi.'
      );
      return;
    }

    setListening(true);
    const session = startListening();
    voiceSessionRef.current = session;
    // Safety net in case the browser's own silence-detection never fires
    // (observed on some mobile browsers) — without this the button would
    // be stuck on "Kuuntelen..." forever with no way out besides a reload.
    const timeoutId = setTimeout(
      () => session.stop('Puhetta ei havaittu 15 sekunnissa — tarkista mikrofonilupa selaimen asetuksista'),
      15000
    );
    try {
      const transcript = await session.result;
      clearTimeout(timeoutId);
      setListening(false);
      setParsingVoice(true);
      const res = await apiFetch<{ items: { food: Food; estimatedGrams: number }[] }>('/ai/parse-voice-food', {
        method: 'POST',
        body: JSON.stringify({ transcript }),
      });
      const added = await Promise.all(
        res.items.map(({ food, estimatedGrams }) =>
          createFoodEntry({
            source: food.source,
            sourceId: food.sourceId,
            name: food.name,
            quantityGrams: estimatedGrams,
            per100g: { kcal: food.kcal, proteinG: food.proteinG, carbsG: food.carbsG, fatG: food.fatG },
          })
        )
      );
      setBasket((prev) => [...prev, ...added]);
      setVoiceSummary(`✨ Lisätty: ${res.items.map((i) => i.food.name).join(', ')}`);
      setTimeout(() => setVoiceSummary(null), 5000);
      loadToday();
    } catch (err) {
      clearTimeout(timeoutId);
      setListening(false);
      if (!manualVoiceStopRef.current) {
        setVoiceError(err instanceof Error ? err.message : 'Puhekirjaus epäonnistui');
      }
    } finally {
      setParsingVoice(false);
      voiceSessionRef.current = null;
      manualVoiceStopRef.current = false;
    }
  }

  function cancelVoiceLog() {
    manualVoiceStopRef.current = true;
    voiceSessionRef.current?.stop();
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
      setLastPhotoBase64(null);
      setShowClarifyForm(false);
      setClarifyInput('');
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
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <span>🍽️</span> Kirjaa ruoka
      </h1>

      {scanning && (
        <Suspense fallback={<p className="text-sm text-ink-muted">Ladataan skanneria...</p>}>
          <BarcodeScanner onDetected={handleBarcodeDetected} onClose={() => setScanning(false)} />
        </Suspense>
      )}

      {manualBarcode !== null && (
        <div className="rounded-2xl border border-sand-200 bg-sand-50 p-3">
          <label className="mb-1 block text-xs font-medium text-ink-muted">EAN-koodi</label>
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
              className="shrink-0 rounded-lg bg-terracotta px-4 text-sm font-medium text-white"
            >
              Hae
            </button>
          </div>
          {scanError && <p className="mt-2 text-sm text-red-600">{scanError}</p>}
          <button
            onClick={() => {
              setManualBarcode(null);
              setScanError(null);
            }}
            className="mt-2 w-full rounded-lg border border-sand-200 py-1.5 text-sm text-ink-soft"
          >
            Peruuta
          </button>
        </div>
      )}

      {manualFoodForm && (
        <div className="space-y-2 rounded-2xl border border-sand-200 bg-sand-50 p-3">
          <input
            type="text"
            placeholder="Nimi"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
            className={inputClass}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              inputMode="decimal"
              placeholder="kcal / 100g"
              value={manualKcal}
              onChange={(e) => setManualKcal(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="proteiini g"
              value={manualProtein}
              onChange={(e) => setManualProtein(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="hiilihydraatti g"
              value={manualCarbs}
              onChange={(e) => setManualCarbs(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="rasva g"
              value={manualFat}
              onChange={(e) => setManualFat(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Yksikkö (esim. kananmuna)"
              value={manualUnitLabel}
              onChange={(e) => setManualUnitLabel(e.target.value)}
              className={inputClass}
            />
            <input
              type="text"
              inputMode="decimal"
              placeholder="g / kpl (valinnainen)"
              value={manualUnitWeight}
              onChange={(e) => setManualUnitWeight(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setManualFoodForm(false)}
              className="flex-1 rounded-lg border border-sand-200 py-2 text-sm text-ink-soft"
            >
              Peruuta
            </button>
            <button
              onClick={createManualFood}
              disabled={creatingFood}
              className="flex-1 rounded-lg bg-terracotta py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {creatingFood ? '...' : 'Lisää'}
            </button>
          </div>
        </div>
      )}

      {idle && (
        <>
          <input
            type="text"
            placeholder="Hae ruokaa..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-2 w-full rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-ink placeholder-ink-faint outline-none focus:border-terracotta/60"
          />
          <div className="mb-2 flex gap-2">
            <button
              onClick={() => {
                setScanError(null);
                setScanning(true);
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm text-ink transition hover:border-sand-300"
              title="Skannaa tuotteen viivakoodi kameralla"
            >
              <span>📷</span> Skannaa viivakoodi
            </button>
            <button
              onClick={() => setShowPhotoForm((v) => !v)}
              disabled={estimatingPhoto}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm text-ink transition hover:border-sand-300 disabled:opacity-50"
              title="Ota kuva annoksesta — tekoäly arvioi ravintosisällön"
            >
              <span>{estimatingPhoto ? '…' : '📸'}</span> Kuva-arvio
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelected}
              className="hidden"
            />
          </div>
          {showPhotoForm && (
            <div className="mb-2 flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                placeholder="Tarkenna etukäteen (valinnainen), esim. Valio vadelmajogurtti"
                value={preClarifyInput}
                onChange={(e) => setPreClarifyInput(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-sand-200 bg-sand-50 px-2.5 py-1.5 text-sm text-ink outline-none focus:border-terracotta/60"
              />
              <button
                onClick={() => photoInputRef.current?.click()}
                className="shrink-0 rounded-lg bg-terracotta px-3 py-1.5 text-sm font-medium text-white"
                title="Ota kuva"
              >
                📸
              </button>
            </div>
          )}
          <button
            onClick={listening ? cancelVoiceLog : handleVoiceLog}
            disabled={parsingVoice}
            className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-sm text-ink transition hover:border-sand-300 disabled:opacity-50"
            title={listening ? 'Lopeta kuuntelu' : 'Sano ääneen mitä söit — tekoäly kirjaa sen puolestasi'}
          >
            <span>{listening ? '⏹️' : parsingVoice ? '…' : '🎤'}</span>
            {listening ? 'Lopeta (kuuntelen...)' : parsingVoice ? 'Käsitellään...' : 'Puhu mitä söit'}
          </button>
          {voiceError && <p className="mb-2 text-sm text-red-600">{voiceError}</p>}
          {voiceSummary && <p className="mb-2 text-sm text-terracotta">{voiceSummary}</p>}
          <div className="-ml-2 mb-1 flex flex-wrap gap-x-2 text-xs">
            <button onClick={() => setManualBarcode('')} className="px-2 py-2 text-terracotta">
              Syötä EAN käsin
            </button>
            <button onClick={() => setManualFoodForm(true)} className="px-2 py-2 text-terracotta">
              + Lisää ruoka-aine käsin
            </button>
          </div>
          {estimatingPhoto && <p className="mb-2 text-sm text-ink-muted">✨ Analysoidaan kuvaa...</p>}
          {photoError && <p className="mb-2 text-sm text-red-600">{photoError}</p>}
          {scanError && <p className="mb-2 text-sm text-red-600">{scanError}</p>}

          {query.trim() === '' && templates.length > 0 && (
            <>
              <h2 className="mb-1.5 text-sm font-medium text-ink-soft">⭐ Annokset</h2>
              <div className="mb-3 flex flex-wrap gap-2">
                {templates.map((t) => (
                  <button
                    key={t._id}
                    onClick={() => applyTemplate(t)}
                    className="rounded-lg border border-sand-200 bg-sand-50 px-3 py-1.5 text-sm text-ink transition hover:border-sand-300"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </>
          )}

          {query.trim() === '' && favorites.length > 0 && (
            <>
              <h2 className="mb-1.5 text-sm font-medium text-ink-soft">⭐ Pikavalinnat</h2>
              <div className="mb-3 space-y-1.5">
                {favorites.map((food) => (
                  <button
                    key={food._id}
                    onClick={() => setSelected(food)}
                    className="block w-full rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-left transition hover:border-sand-300"
                  >
                    <div className="font-medium text-ink">{food.name}</div>
                    <div className="text-xs text-ink-muted">{Math.round(food.kcal)} kcal / 100g</div>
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
                className="flex w-full items-center gap-3 rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5 text-left transition hover:border-sand-300"
              >
                {food.imageUrl ? (
                  <img
                    src={food.imageUrl}
                    alt=""
                    className="h-10 w-10 shrink-0 rounded-lg border border-sand-200 bg-white object-contain"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sand-200 bg-white text-base">
                    🍽️
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-medium text-ink">
                    {food.name}
                    {food.brand && <span className="text-ink-muted"> · {food.brand}</span>}
                  </div>
                  <div className="text-xs text-ink-muted">
                    {Math.round(food.kcal)} kcal / 100g
                    {food.packageSize && ` · ${food.packageSize}`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {selected && (
        <div className="rounded-2xl border border-terracotta/40 bg-sand-50 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <span className="font-medium text-ink">{selected.name}</span>
              {selected.brand && <span className="ml-1.5 text-xs text-ink-muted">· {selected.brand}</span>}
            </div>
            <button onClick={toggleFavorite} disabled={togglingFavorite} className="text-lg disabled:opacity-50">
              {selected.isFavorite ? '⭐' : '☆'}
            </button>
          </div>
          {selected.source === 'ai_estimate' && (
            <>
              <p className="mb-2 text-xs text-amber-700">
                ✨ Tekoälyn arvio kuvasta — tarkista ja säädä grammamäärää tarpeen mukaan.
              </p>
              {lastPhotoBase64 &&
                (showClarifyForm ? (
                  <div className="mb-3 flex items-center gap-1.5">
                    <input
                      type="text"
                      autoFocus
                      placeholder="Mikä tämä tarkalleen on? (esim. Valio vadelmajogurtti)"
                      value={clarifyInput}
                      onChange={(e) => setClarifyInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && refineEstimate()}
                      className="min-w-0 flex-1 rounded-lg border border-sand-200 bg-sand-50 px-2.5 py-1.5 text-sm text-ink outline-none focus:border-terracotta/60"
                    />
                    <button
                      onClick={refineEstimate}
                      disabled={refiningEstimate || !clarifyInput.trim()}
                      className="rounded-lg bg-terracotta px-2.5 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                    >
                      {refiningEstimate ? '...' : '✓'}
                    </button>
                    <button
                      onClick={() => setShowClarifyForm(false)}
                      className="rounded-lg bg-sand-100 px-2.5 py-1.5 text-sm text-ink-soft"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setShowClarifyForm(true)} className="mb-3 text-xs text-terracotta">
                    ✏️ Tarkenna mikä tämä tarkalleen on
                  </button>
                ))}
            </>
          )}

          {editingUnitWeight ? (
            <div className="mb-3 flex items-end gap-1.5 rounded-lg border border-sand-200 bg-sand-50 p-2.5">
              <input
                type="text"
                placeholder="Yksikkö (esim. kananmuna)"
                value={unitLabelInput}
                onChange={(e) => setUnitLabelInput(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1.5 text-sm text-ink outline-none focus:border-terracotta/60"
              />
              <input
                type="text"
                inputMode="decimal"
                placeholder="g / kpl"
                value={unitWeightInput}
                onChange={(e) => setUnitWeightInput(e.target.value)}
                className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1.5 text-center text-sm text-ink outline-none focus:border-terracotta/60"
              />
              <button
                onClick={saveUnitWeight}
                disabled={savingUnitWeight}
                className="rounded-lg bg-terracotta px-2.5 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                ✓
              </button>
              <button
                onClick={() => setEditingUnitWeight(false)}
                className="rounded-lg bg-sand-100 px-2.5 py-1.5 text-sm text-ink-soft"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setUnitLabelInput(selected.unitLabel ?? '');
                setUnitWeightInput(selected.unitWeightG ? String(selected.unitWeightG) : '');
                setEditingUnitWeight(true);
              }}
              className="mb-3 text-xs text-terracotta"
            >
              {selected.unitWeightG
                ? `✏️ ${selected.unitLabel ?? 'kpl'}-paino: ${selected.unitWeightG} g`
                : '+ Aseta kpl-paino (esim. kananmuna)'}
            </button>
          )}

          <div className="mb-4 flex items-center gap-2">
            {selected.unitWeightG && (
              <div className="flex overflow-hidden rounded-lg border border-sand-200 text-xs">
                <button
                  onClick={() => toggleQuantityMode('units')}
                  className={`px-2 py-1.5 ${quantityMode === 'units' ? 'bg-terracotta text-white' : 'text-ink-soft'}`}
                >
                  {selected.unitLabel ?? 'kpl'}
                </button>
                <button
                  onClick={() => toggleQuantityMode('grams')}
                  className={`px-2 py-1.5 ${quantityMode === 'grams' ? 'bg-terracotta text-white' : 'text-ink-soft'}`}
                >
                  g
                </button>
              </div>
            )}
            {quantityMode === 'units' && selected.unitWeightG ? (
              <DecimalInput
                value={unitCount}
                onValueChange={updateUnitCount}
                className="w-20 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1.5 text-center text-ink outline-none focus:border-terracotta/60"
              />
            ) : (
              <DecimalInput
                value={grams}
                onValueChange={setGrams}
                className="w-24 rounded-lg border border-sand-200 bg-sand-50 px-2 py-1.5 text-center text-ink outline-none focus:border-terracotta/60"
              />
            )}
            {!(quantityMode === 'units' && selected.unitWeightG) && <span className="text-ink-muted">g</span>}
            <span className="ml-auto text-sm text-ink-muted">{Math.round((selected.kcal * grams) / 100)} kcal</span>
          </div>
          {quantityMode === 'units' && selected.unitWeightG && (
            <p className="-mt-2 mb-4 text-xs text-ink-faint">≈ {grams} g</p>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => {
                setSelected(null);
                setLastPhotoBase64(null);
                setShowClarifyForm(false);
                setClarifyInput('');
              }}
              className="flex-1 rounded-xl border border-sand-200 py-2 text-ink-soft"
            >
              Peruuta
            </button>
            <button
              onClick={addToBasket}
              disabled={addingToBasket}
              className="flex-1 rounded-xl bg-terracotta py-2 font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
            >
              {addingToBasket ? '...' : 'Lisää annokseen'}
            </button>
          </div>
        </div>
      )}

      {basket.length > 0 && (
        <div className="mt-4 rounded-2xl border border-terracotta/40 bg-sand-50 p-4">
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
                className="flex items-center justify-between rounded-xl border border-sand-200 bg-sand-50 px-3 py-2"
              >
                <div>
                  <div className="text-sm font-medium text-ink">{item.name}</div>
                  <div className="text-xs text-ink-muted">
                    {item.quantityGrams} g · {Math.round((item.per100g.kcal * item.quantityGrams) / 100)} kcal
                  </div>
                </div>
                <button
                  onClick={() => removeFromBasket(idx)}
                  disabled={removingId === item.entryId}
                  className="text-sm text-red-600 disabled:opacity-50"
                >
                  {removingId === item.entryId ? '...' : 'Poista'}
                </button>
              </div>
            ))}
          </div>
          <label
            className={`mb-3 flex items-center gap-2 text-sm ${mealName.trim() ? 'text-ink-soft' : 'text-ink-faint'}`}
          >
            <input
              type="checkbox"
              checked={saveAsTemplate}
              disabled={!mealName.trim()}
              onChange={(e) => setSaveAsTemplate(e.target.checked)}
              className="h-4 w-4 rounded border-sand-200 bg-sand-50"
            />
            Tallenna myös pikavalinnaksi
          </label>
          <div className="flex items-center gap-2">
            <span className="text-sm text-ink-muted">{Math.round(basketKcal)} kcal yhteensä</span>
            <div className="ml-auto flex gap-2">
              <button onClick={clearBasket} className="rounded-xl border border-sand-200 px-4 py-2 text-sm text-ink-soft">
                Tyhjennä
              </button>
              <button
                onClick={saveBasket}
                disabled={savingBasket}
                className="rounded-xl bg-terracotta px-4 py-2 text-sm font-medium text-white transition hover:bg-terracotta-400 disabled:opacity-50"
              >
                {savingBasket ? '...' : 'Tallenna annoksena'}
              </button>
            </div>
          </div>
          {basketSaved && <p className="mt-2 text-center text-sm text-terracotta">Tallennettu!</p>}
        </div>
      )}

      <h2 className="mb-2 mt-6 font-semibold text-ink">Tänään ({Math.round(totalKcal)} kcal)</h2>
      <div className="space-y-1.5">
        {todayGroups.map((group, groupIdx) =>
          group.label ? (
            <div key={`g-${groupIdx}`} className="rounded-xl border border-sand-200 bg-sand-50 px-3 py-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium text-terracotta">{group.label}</span>
                <span className="text-xs text-ink-muted">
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
