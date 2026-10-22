import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { WorkoutModel } from '../models/Workout.js';
import { ExerciseModel } from '../models/Exercise.js';
import { FoodModel } from '../models/Food.js';

export const aiRouter = Router();
aiRouter.use(requireAuth);

const MODEL = 'claude-sonnet-5';
const IMAGE_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];

function getClient(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  return new Anthropic();
}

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
          content: `Liike: ${exercise.name}\nHistoria (vanhin ensin):\n${lines.join('\n')}`,
        },
      ],
    });
    const text = message.content.find((b) => b.type === 'text')?.text ?? '';
    res.json({ insight: text.trim() });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Analyysi epäonnistui' });
  }
});

aiRouter.post('/suggest-workout', async (req, res) => {
  const { goal } = req.body ?? {};
  const client = getClient();
  if (!client) return res.status(500).json({ error: 'AI-ominaisuus ei ole käytössä (API-avain puuttuu)' });

  const [exercises, recentWorkouts] = await Promise.all([
    ExerciseModel.find().sort({ name: 1 }),
    WorkoutModel.find({ userId: req.userId, status: 'done' }).sort({ date: -1 }).limit(15),
  ]);

  if (exercises.length === 0) {
    return res.status(400).json({ error: 'Ei liikkeitä liikekannassa' });
  }

  const exerciseList = exercises.map((e) => `${e._id.toString()}: ${e.name} (${e.category})`).join('\n');
  const exerciseById = new Map(exercises.map((e) => [e._id.toString(), e]));
  const history = recentWorkouts
    .map((w) => {
      const names = w.entries
        .map((entry) => exerciseById.get(entry.exerciseId.toString())?.name ?? '?')
        .join(', ');
      return `${w.date.toISOString().slice(0, 10)}: ${names}`;
    })
    .join('\n');

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 500,
      thinking: { type: 'disabled' },
      system:
        'Olet treeniapuri. Ehdota käyttäjälle sopiva seuraava treeni hänen liikekannastaan ja viimeaikaisesta ' +
        'treenihistoriasta. Valitse vain olemassa olevia exerciseId-arvoja annetusta listasta. Perustelu suomeksi, lyhyesti.',
      messages: [
        {
          role: 'user',
          content:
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
    res.json({ exerciseIds: validIds, rationale: parsed.rationale });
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
  const { imageBase64, mediaType } = req.body ?? {};
  if (typeof imageBase64 !== 'string' || !imageBase64) {
    return res.status(400).json({ error: 'imageBase64 is required' });
  }
  if (typeof mediaType !== 'string' || !IMAGE_MEDIA_TYPES.includes(mediaType as ImageMediaType)) {
    return res.status(400).json({ error: `mediaType must be one of: ${IMAGE_MEDIA_TYPES.join(', ')}` });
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
        'varma; tämä on aina vain arvio käyttäjälle, joka voi itse säätää annoksen kokoa jälkikäteen.',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType as ImageMediaType, data: imageBase64 } },
            { type: 'text', text: 'Arvioi tämän annoksen ravintosisältö.' },
          ],
        },
      ],
      output_config: {
        format: {
          type: 'json_schema',
          schema: {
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
          },
        },
      },
    });
    const text = message.content.find((b) => b.type === 'text')?.text ?? '{}';
    const parsed = JSON.parse(text) as {
      name: string;
      estimatedGrams: number;
      kcal: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
    };
    const grams = Math.max(1, Math.round(parsed.estimatedGrams) || 1);
    const _id = new Types.ObjectId();
    const food = await FoodModel.create({
      _id,
      source: 'ai_estimate',
      sourceId: _id.toString(),
      name: parsed.name.trim() || 'AI-arvioitu annos',
      kcal: (parsed.kcal / grams) * 100,
      proteinG: (parsed.proteinG / grams) * 100,
      carbsG: (parsed.carbsG / grams) * 100,
      fatG: (parsed.fatG / grams) * 100,
    });
    res.json({ food, estimatedGrams: grams });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'Kuva-arvio epäonnistui' });
  }
});
