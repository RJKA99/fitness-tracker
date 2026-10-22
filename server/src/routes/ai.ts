import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { WorkoutModel } from '../models/Workout.js';
import { ExerciseModel } from '../models/Exercise.js';

export const aiRouter = Router();
aiRouter.use(requireAuth);

const MODEL = 'claude-sonnet-5';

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
