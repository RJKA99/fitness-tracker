import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { requireAiQuota, requireGlobalAiCapacity } from '../middleware/aiQuota.js';
import { WorkoutModel } from '../models/Workout.js';
import { ExerciseModel } from '../models/Exercise.js';
import { FoodModel } from '../models/Food.js';
import { UserModel } from '../models/User.js';

export const aiRouter = Router();
aiRouter.use(requireAuth);
aiRouter.use(requireGlobalAiCapacity);
aiRouter.use(requireAiQuota);

const MODEL = 'claude-sonnet-5';
const IMAGE_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];

function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  return new Anthropic();
}

interface EstimatedItem {
  name: string;
  estimatedGrams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

const ESTIMATED_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    estimatedGrams: { type: 'number' },
    kcal: { type: 'number' },
    proteinG: { type: 'number' },
    carbsG: { type: 'number' },
    fatG: { type: 'number' },
  },
  required: ['name', 'estimatedGrams', 'kcal', 'proteinG', 'carbsG', 'fatG'],
  additionalProperties: false,
} as const;

// Shared by /estimate-food and /parse-voice-food: both get totals for a
// whole portion from the model (not per-100g like the rest of the Food
// schema), so both rescale by the model's own grams estimate before saving
// — that keeps the normal per-100g×quantityGrams math working unchanged
// everywhere else the Food is used (search results, basket, etc).
async function createEstimatedFood(
  source: 'ai_estimate' | 'voice_estimate',
  item: EstimatedItem,
  fallbackName: string
) {
  const grams = Math.max(1, Math.round(item.estimatedGrams) || 1);
  const _id = new Types.ObjectId();
  const food = await FoodModel.create({
    _id,
    source,
    sourceId: _id.toString(),
    name: item.name.trim() || fallbackName,
    kcal: (item.kcal / grams) * 100,
    proteinG: (item.proteinG / grams) * 100,
    carbsG: (item.carbsG / grams) * 100,
    fatG: (item.fatG / grams) * 100,
  });
  return { food, estimatedGrams: grams };
}

// The user's own "Oma tilanne" text (set on the profile page), as a prompt
// section for the training features. Food estimation doesn't use it.
async function personalContext(userId: string): Promise<{ section: string; updatedAt: Date | null }> {
  const user = await UserModel.findById(userId).select('aiContext aiContextUpdatedAt');
  const text = user?.aiContext?.trim();
  if (!text) return { section: '', updatedAt: null };
  return {
    section: `Käyttäjän oma kuvaus tilanteestaan (ota huomioon, se menee yleisten oletusten edelle):\n${text}\n\n`,
    updatedAt: user?.aiContextUpdatedAt ?? null,
  };
}

const DAY_MS = 86_400_000;

function formatSet(s: {
  weightKg?: number | null;
  reps?: number | null;
  minutes?: number | null;
  kcal?: number | null;
}): string {
  if (s.minutes !== undefined || s.kcal !== undefined) return `${s.minutes ?? 0} min / ${s.kcal ?? 0} kcal`;
  if (s.weightKg === undefined) return `${s.reps ?? 0} toistoa`;
  return `${s.weightKg ?? 0}kg x ${s.reps ?? 0}`;
}

aiRouter.post('/progress-insight', async (req, res) => {
  const { exerciseId } = req.body ?? {};
  if (typeof exerciseId !== 'string' || !Types.ObjectId.isValid(exerciseId)) {
    return res.status(400).json({ error: 'exerciseId (valid id) is required' });
  }
  const client = getClient();
  if (!client) return res.status(500).json({ error: 'AI-ominaisuus ei ole käytössä (API-avain puuttuu)' });

  const exercise = await ExerciseModel.findById(exerciseId);
  if (!exercise) return res.status(404).json({ error: 'Exercise not found' });

  const workouts = await WorkoutModel.find({
    userId: req.userId,
    status: 'done',
    'entries.exerciseId': exerciseId,
  }).sort({ date: 1 });

  if (workouts.length === 0) {
    return res.json({ insight: 'Ei vielä kirjattua historiaa tälle liikkeelle — tee ensin muutama treeni.' });
  }

  const context = await personalContext(req.userId!);
  const lines = workouts.map((w) => {
    const entry = w.entries.find((e) => e.exerciseId.toString() === exerciseId);
    const sets = entry?.sets.map(formatSet).join(', ') ?? '';
    return `${w.date.toISOString().slice(0, 10)}: ${sets}`;
  });

  try {
    const message = await client.messages.create({
      model: MODEL,
      // Generous ceiling, not a target length — the system prompt asks for a
      // short answer by default, but with a lot of history there can be more
      // to say, and a hard cap here would silently truncate mid-sentence
      // instead of letting the model finish on its own (stop_reason "end_turn").
      max_tokens: 800,
      thinking: { type: 'disabled' },
      system:
        'Olet treeniapuri. Saat yhden liikkeen treenihistorian. Kirjoita suomenkielinen analyysi kehityksestä: ' +
        'mikä kehittyy, mikä junnaa, ja yksi käytännön vinkki. Pidä vastaus ytimekkäänä (muutama virke) kun ' +
        'historia on lyhyt, mutta jos dataa ja huomionarvoisia asioita on paljon, käytä tarvittaessa enemmän tilaa ' +
        '— älä jätä mitään kesken vain lyhyyden vuoksi. Ei tervehdyksiä, ei listauksia, pelkkä leipäteksti.',
      messages: [
        {
          role: 'user',
          content: `${context.section}Liike: ${exercise.name}\nHistoria (vanhin ensin):\n${lines.join('\n')}`,
        },
      ],
    });
    const text = message.content.find((b) => b.type === 'text')?.text ?? '';
    res.json({ insight: text.trim(), contextUpdatedAt: context.updatedAt });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Analyysi epäonnistui' });
  }
});

aiRouter.post('/suggest-workout', async (req, res) => {
  const { goal } = req.body ?? {};
  const client = getClient();
  if (!client) return res.status(500).json({ error: 'AI-ominaisuus ei ole käytössä (API-avain puuttuu)' });

  const [exercises, recentWorkouts, context] = await Promise.all([
    ExerciseModel.find().sort({ name: 1 }),
    WorkoutModel.find({ userId: req.userId, status: 'done' }).sort({ date: -1 }).limit(20),
    personalContext(req.userId!),
  ]);

  if (exercises.length === 0) {
    return res.status(400).json({ error: 'Ei liikkeitä liikekannassa' });
  }

  const exerciseList = exercises.map((e) => `${e._id.toString()}: ${e.name} (${e.category})`).join('\n');
  const exerciseById = new Map(exercises.map((e) => [e._id.toString(), e]));
  // Each line carries the workout's own name ("Selkätreeni", …) and how many
  // days ago it was — the name is the best signal of the user's split, and
  // without today's date the model can't tell "2 days ago" from "2 weeks ago".
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const history = recentWorkouts
    .map((w) => {
      const daysAgo = Math.floor((now.getTime() - w.date.getTime()) / DAY_MS);
      const names = w.entries
        .map((entry) => exerciseById.get(entry.exerciseId.toString())?.name ?? '?')
        .join(', ');
      return `${w.date.toISOString().slice(0, 10)} (${daysAgo} pv sitten) "${w.name || 'Treeni'}": ${names}`;
    })
    .join('\n');

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 500,
      thinking: { type: 'disabled' },
      system:
        'Olet treeniapuri. Ehdota käyttäjälle sopiva seuraava treeni hänen liikekannastaan ja viimeaikaisesta ' +
        'treenihistoriasta. Päättele käyttäjän treenijako treenien nimistä ja siitä, mitkä liikkeet on tehty ' +
        'samoina päivinä — älä oleta push/pull/legs-jakoa liikkeiden kategorioiden perusteella; kategoria kertoo ' +
        'vain liikkeen tyypin. Jos treenillä on tuttu nimi, ehdota sen tyypillisiä liikkeitä. Älä ehdota ' +
        'lihasryhmiä, joita on treenattu viimeisen kahden päivän aikana, ellei käyttäjä erikseen pyydä. Jos käyttäjä ' +
        'on kuvannut tilanteensa, se menee yleisten oletusten edelle. Valitse vain olemassa olevia exerciseId-arvoja ' +
        'annetusta listasta. Perustelu suomeksi, lyhyesti.',
      messages: [
        {
          role: 'user',
          content:
            context.section +
            `Tänään on ${today}.\n\n` +
            `Liikekanta (id: nimi (kategoria)):\n${exerciseList}\n\n` +
            `Viimeaikainen treenihistoria (uusin ensin):\n${history || 'Ei historiaa.'}\n\n` +
            `Tavoite: ${typeof goal === 'string' && goal.trim() ? goal.trim() : 'Ei erityistä tavoitetta — tasapainoinen treeni.'}`,
        },
      ],
      output_config: {
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: {
              exerciseIds: { type: 'array', items: { type: 'string' } },
              rationale: { type: 'string' },
            },
            required: ['exerciseIds', 'rationale'],
            additionalProperties: false,
          },
        },
      },
    });
    const text = message.content.find((b) => b.type === 'text')?.text ?? '{}';
    const parsed = JSON.parse(text) as { exerciseIds: string[]; rationale: string };
    const validIds = parsed.exerciseIds.filter((id) => exerciseById.has(id));
    res.json({ exerciseIds: validIds, rationale: parsed.rationale, contextUpdatedAt: context.updatedAt });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Ehdotus epäonnistui' });
  }
});

// Estimates a plate/meal's nutrition from a photo — mainly for food that has
// no barcode or dataset entry at all, like a buffet lunch. The model's
// estimate is for the whole visible portion, not per 100g like the rest of
// the Food schema, so it's rescaled by the model's own grams estimate before
// saving — that keeps the normal per-100g×quantityGrams math working
// unchanged everywhere else the Food is used (search results, basket, etc).
aiRouter.post('/estimate-food', async (req, res) => {
  const { imageBase64, mediaType, clarification } = req.body ?? {};
  if (typeof imageBase64 !== 'string' || !imageBase64) {
    return res.status(400).json({ error: 'imageBase64 is required' });
  }
  if (typeof mediaType !== 'string' || !IMAGE_MEDIA_TYPES.includes(mediaType as ImageMediaType)) {
    return res.status(400).json({ error: `mediaType must be one of: ${IMAGE_MEDIA_TYPES.join(', ')}` });
  }
  if (clarification !== undefined && (typeof clarification !== 'string' || !clarification.trim())) {
    return res.status(400).json({ error: 'clarification must be a non-empty string when provided' });
  }
  const client = getClient();
  if (!client) return res.status(500).json({ error: 'AI-ominaisuus ei ole käytössä (API-avain puuttuu)' });

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 500,
      thinking: { type: 'disabled' },
      system:
        'Olet ravitsemusarvioija. Saat kuvan annoksesta tai lautasesta. Arvioi näkymän perusteella koko annoksen ' +
        'paino grammoina ja koko annoksen ravintosisältö (kcal, proteiini, hiilihydraatit, rasva) — ei per 100g, ' +
        'vaan juuri tälle näkyvälle annokselle kokonaisuudessaan. Anna paras arvauksesi vaikka et olisi täysin ' +
        'varma; tämä on aina vain arvio käyttäjälle, joka voi itse säätää annoksen kokoa jälkikäteen. Jos käyttäjä ' +
        'antaa tarkennuksen siitä mikä tuote tarkalleen on (esim. merkki tai tuotenimi), käytä sitä ' +
        'ravintosisällön arvioinnissa ensisijaisena tietona kuvan rinnalla — se on luotettavampi kuin pelkkä ' +
        'visuaalinen arvaus.',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType as ImageMediaType, data: imageBase64 } },
            {
              type: 'text',
              text:
                typeof clarification === 'string' && clarification.trim()
                  ? `Arvioi tämän annoksen ravintosisältö. Käyttäjän tarkennus siitä mikä tämä tarkalleen on: ${clarification.trim()}`
                  : 'Arvioi tämän annoksen ravintosisältö.',
            },
          ],
        },
      ],
      output_config: {
        format: { type: 'json_schema', schema: ESTIMATED_ITEM_SCHEMA },
      },
    });
    const text = message.content.find((b) => b.type === 'text')?.text ?? '{}';
    const parsed = JSON.parse(text) as EstimatedItem;
    const { food, estimatedGrams } = await createEstimatedFood('ai_estimate', parsed, 'AI-arvioitu annos');
    res.json({ food, estimatedGrams });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Kuva-arvio epäonnistui' });
  }
});

// Parses a spoken description of what was eaten ("kaksi munaa ja
// paahtoleipää") into one or more food items with estimated quantities and
// nutrition — the transcript comes from the browser's own speech
// recognition (see client/src/utils/speech.ts), so this endpoint only ever
// receives text, never audio.
aiRouter.post('/parse-voice-food', async (req, res) => {
  const { transcript } = req.body ?? {};
  if (typeof transcript !== 'string' || !transcript.trim()) {
    return res.status(400).json({ error: 'transcript is required' });
  }
  const client = getClient();
  if (!client) return res.status(500).json({ error: 'AI-ominaisuus ei ole käytössä (API-avain puuttuu)' });

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 1000,
      thinking: { type: 'disabled' },
      system:
        'Olet ravitsemusavustaja. Käyttäjä sanoo ääneen mitä söi tai joi. Pilko kuvaus yksittäisiksi ruoka-aineiksi ' +
        'tai annoksiksi. Arvioi kullekin paino grammoina ja koko kyseisen määrän ravintosisältö (kcal, proteiini, ' +
        'hiilihydraatit, rasva) — ei per 100g, vaan juuri sille määrälle jonka käyttäjä mainitsi. Jos käyttäjä ' +
        'mainitsee kappalemäärän (esim. "kaksi munaa"), käytä sitä. Anna paras arvauksesi vaikka et olisi varma; ' +
        'tämä on aina vain arvio jota käyttäjä voi säätää jälkikäteen.',
      messages: [{ role: 'user', content: transcript.trim() }],
      output_config: {
        format: {
          type: 'json_schema',
          schema: {
            type: 'object',
            properties: { items: { type: 'array', items: ESTIMATED_ITEM_SCHEMA } },
            required: ['items'],
            additionalProperties: false,
          },
        },
      },
    });
    const text = message.content.find((b) => b.type === 'text')?.text ?? '{}';
    const parsed = JSON.parse(text) as { items: EstimatedItem[] };
    if (parsed.items.length === 0) {
      return res.status(422).json({ error: 'Puheesta ei tunnistettu ruokaa' });
    }
    const items = await Promise.all(
      parsed.items.map((item) => createEstimatedFood('voice_estimate', item, 'Puheella kirjattu'))
    );
    res.json({ items });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Puhekirjaus epäonnistui' });
  }
});
