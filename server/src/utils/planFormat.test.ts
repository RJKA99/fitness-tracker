import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPlanText, parsePlanText, parseTarget } from './planFormat.js';

const SAMPLE = `# Kevät 2027
Kesto: 8 viikkoa
Tahti: 4–6 treeniä / vko
Tavoite: pakarat ja selkä

## Jalkatreeni 1
* Hack squat: 3 × 8–10 @ 80 kg
* Bootybuilder: 3 x 10-12 @ 64kg
- Kaapelipotkut: 3 × 12–15 @ 10 kg (per jalka)
* Portaat: 30 min
> Lämmittely 5 min

## Vatsat kotona
* Bicycle rutistukset: 3 × 20–25
- Heel touch: 3 × 40
`;

test('parses the spec sample', () => {
  const { plan, errors } = parsePlanText(SAMPLE);
  assert.deepEqual(errors, []);
  assert.equal(plan!.name, 'Kevät 2027');
  assert.equal(plan!.durationWeeks, 8);
  assert.deepEqual(plan!.pace, { min: 4, max: 6 });
  assert.deepEqual(plan!.notes, [{ key: 'Tavoite', value: 'pakarat ja selkä' }]);
  assert.equal(plan!.workouts.length, 2);
  const [hack, booty, potkut, portaat] = plan!.workouts[0].exercises;
  assert.deepEqual(
    { name: hack.name, core: hack.core, sets: hack.sets, repsMin: hack.repsMin, repsMax: hack.repsMax, weightKg: hack.weightKg },
    { name: 'Hack squat', core: true, sets: 3, repsMin: 8, repsMax: 10, weightKg: 80 }
  );
  assert.equal(booty.weightKg, 64);
  assert.equal(potkut.core, false);
  assert.equal(potkut.note, 'per jalka');
  assert.equal(portaat.minutes, 30);
  assert.equal(portaat.note, 'Lämmittely 5 min');
  const heel = plan!.workouts[1].exercises[1];
  assert.deepEqual([heel.repsMin, heel.repsMax, heel.weightKg], [40, 40, undefined]);
});

test('decimal comma weights and fixed reps', () => {
  const r = parseTarget('5 × 5 @ 57,5 kg');
  assert.ok(!('error' in r));
  assert.deepEqual(r.target, { sets: 5, repsMin: 5, repsMax: 5, weightKg: 57.5 });
});

test('reports bad lines with line numbers and never guesses', () => {
  const { errors } = parsePlanText('# P\n## A\n* Kyykky: kolme sarjaa\nrandom text\n- Dippi: 3 × 10\n');
  assert.equal(errors.length, 3);
  assert.match(errors[0].message, /^Rivi 3: tavoitetta ei tunnistettu/);
  assert.match(errors[1].message, /^Rivi 4: riviä ei tunnistettu/);
  // Workout A ends up with only an optional exercise
  assert.match(errors[2].message, /ydinliike/);
});

test('requires a title first and at least one workout', () => {
  assert.match(parsePlanText('## A\n* X: 3 × 5').errors[0].message, /ohjelman nimi/);
  assert.match(parsePlanText('# P\nTavoite: x').errors[0].message, /ei ole yhtään treeniä/);
});

test('rejects out-of-range values and duplicate workout names', () => {
  const { errors } = parsePlanText('# P\n## A\n* X: 11 × 5\n* Y: 3 × 10–8\n## a\n* Z: 3 × 5');
  // 11 sets, 10–8 reps, duplicate "a" — and A is left with no valid exercises
  assert.deepEqual(
    errors.map((e) => e.line),
    [3, 4, 5, 2]
  );
});

test('ignores code fences an AI chat wraps the plan in', () => {
  const { errors } = parsePlanText('```\n' + SAMPLE + '```');
  assert.deepEqual(errors, []);
});

test('round-trips through formatPlanText', () => {
  const first = parsePlanText(SAMPLE).plan!;
  const again = parsePlanText(formatPlanText(first)).plan!;
  const strip = (p: typeof first) => JSON.stringify(p, (k, v) => (k === 'line' ? undefined : v));
  assert.equal(strip(again), strip(first));
});

test('exercise matching: exact, alias, suggestion, new', async () => {
  const { matchExercise } = await import('./exerciseMatch.js');
  const catalog = [
    { _id: '1', name: 'Hack squat' },
    { _id: '2', name: 'Lat pulldown machine' },
    { _id: '3', name: 'Penkkipunnerrus' },
  ];
  const aliases = new Map([['hack kyykky', '1']]);
  assert.equal(matchExercise('hack  SQUAT', { weightKg: 80 }, catalog, aliases).status, 'exact');
  assert.equal(matchExercise('Hack-kyykky', { weightKg: 80 }, catalog, aliases).exerciseId, '1');
  const s = matchExercise('Lat pulldown', { weightKg: 80 }, catalog, aliases);
  assert.equal(s.status, 'suggest');
  assert.equal(s.suggestions[0].exerciseId, '2');
  const n = matchExercise('Portaat', { minutes: 30 }, catalog, aliases);
  assert.deepEqual([n.status, n.guessedCategory], ['new', 'cardio']);
});
