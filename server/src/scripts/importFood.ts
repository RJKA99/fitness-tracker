import 'dotenv/config';
import mongoose from 'mongoose';
import { getDb } from '../db.js';
import { FoodModel } from '../models/Food.js';

// One-time import of THL's Fineli open food-composition dataset (CC-BY,
// Terveyden ja hyvinvoinnin laitos). fineli.fi itself sits behind a
// Cloudflare challenge that blocks scripted downloads, so this pulls the
// same open-data CSV release via a public GitHub mirror of the package
// (github.com/mafredri/fineli-sql, data/Fineli_Rel16_open).
const BASE_URL =
  'https://raw.githubusercontent.com/mafredri/fineli-sql/master/data/Fineli_Rel16_open';

const KJ_PER_KCAL = 4.184;

async function fetchCsvRows(filename: string): Promise<string[][]> {
  const res = await fetch(`${BASE_URL}/${filename}`);
  if (!res.ok) throw new Error(`Failed to fetch ${filename}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const text = buf.toString('latin1'); // source CSVs are ISO-8859-1
  return text
    .split(/\r?\n/)
    .filter((line) => line.length > 0)
    .slice(1) // drop header row
    .map((line) => line.split(';'));
}

function parseFinnishNumber(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number(raw.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

async function run() {
  console.log('Fetching Fineli CSV data...');
  const [nameRows, valueRows] = await Promise.all([
    fetchCsvRows('foodname_FI.csv'), // FOODID;FOODNAME;LANG
    fetchCsvRows('component_value.csv'), // FOODID;EUFDNAME;BESTLOC;ACQTYPE;METHTYPE
  ]);

  const namesById = new Map<string, string>();
  for (const [foodId, foodName, lang] of nameRows) {
    if (lang === 'FI' && foodId && foodName) namesById.set(foodId, foodName);
  }

  type Nutrients = { ENERC?: number; PROT?: number; CHOAVL?: number; FAT?: number };
  const nutrientsById = new Map<string, Nutrients>();
  for (const [foodId, eufdname, bestloc] of valueRows) {
    if (!foodId || !eufdname) continue;
    if (eufdname !== 'ENERC' && eufdname !== 'PROT' && eufdname !== 'CHOAVL' && eufdname !== 'FAT') continue;
    const entry = nutrientsById.get(foodId) ?? {};
    entry[eufdname as keyof Nutrients] = parseFinnishNumber(bestloc);
    nutrientsById.set(foodId, entry);
  }

  const foods = [...namesById.entries()].map(([fineliId, name]) => {
    const n = nutrientsById.get(fineliId) ?? {};
    return {
      source: 'fineli' as const,
      sourceId: fineliId,
      name,
      kcal: (n.ENERC ?? 0) / KJ_PER_KCAL,
      proteinG: n.PROT ?? 0,
      carbsG: n.CHOAVL ?? 0,
      fatG: n.FAT ?? 0,
    };
  });

  console.log(`Parsed ${foods.length} foods. Connecting to database...`);
  await getDb();

  for (const food of foods) {
    await FoodModel.findOneAndUpdate({ source: food.source, sourceId: food.sourceId }, food, { upsert: true });
  }

  console.log(`Imported ${foods.length} foods into the Food collection.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
