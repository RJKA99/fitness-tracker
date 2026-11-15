import { UserModel } from '../models/User.js';
import { WorkoutModel } from '../models/Workout.js';
import { ExerciseModel } from '../models/Exercise.js';
import { WeightEntryModel } from '../models/WeightEntry.js';
import { PlanModel } from '../models/Plan.js';
import { computeProgressSummary } from './progressSummary.js';
import { formatPlanText, type ParsedPlan } from './planFormat.js';

const DAY_MS = 86_400_000;
const HISTORY_DAYS = 56;

const FORMAT_SPEC = `Kirjoita ohjelma TÄSMÄLLEEN tässä muodossa (pelkkä ohjelmateksti, ei muuta):

# <ohjelman nimi>
Kesto: <viikkoja> viikkoa
Tahti: <min>–<max> treeniä / vko
Tavoite: <lyhyt kuvaus>

## <treenin nimi>
* <liike>: <sarjat> × <toistot min>–<max> @ <paino> kg
- <valinnainen liike>: <sarjat> × <toistot>
* <cardio>: <minuutit> min
> <vapaaehtoinen huomio edelliseen liikkeeseen>

Säännöt:
- "* " = ydinliike (2–3 per treeni, tehdään aina), "- " = valinnainen (jätetään pois kiireisenä päivänä).
- Painoliikkeet: "3 × 8–10 @ 80 kg" (desimaalit pilkulla, esim. 57,5 kg). Kehonpaino: "3 × 15–20". Cardio: "30 min".
- 3–6 treeniä, ei viikonpäiviä: treenit tehdään kierrossa sitä mukaa kun ehditään.
- Käytä liikkeille täsmälleen samoja nimiä kuin käyttäjän liikelistassa aina kun mahdollista.
- Aseta painot käyttäjän viimeisimpien tulosten perusteella.
- Rivi "( … )" tavoitteen perässä on vapaa huomio, esim. "(per jalka)".`;

const EXAMPLE = `# Kevät 2027
Kesto: 8 viikkoa
Tahti: 4–6 treeniä / vko
Tavoite: pakarat ja selkä

## Jalkatreeni 1
* Hack squat: 3 × 8–10 @ 80 kg
* Bootybuilder: 3 × 10–12 @ 64 kg
- Polven koukistaja: 3 × 10–12 @ 55 kg
* Portaat: 30 min`;

function fmtSets(sets: { weightKg?: number | null; reps?: number | null; minutes?: number | null; kcal?: number | null }[]) {
  return sets
    .map((s) =>
      s.minutes || s.kcal
        ? `${s.minutes ?? 0} min/${s.kcal ?? 0} kcal`
        : s.weightKg
          ? `${String(s.weightKg).replace('.', ',')}×${s.reps ?? 0}`
          : `${s.reps ?? 0} toistoa`
    )
    .join(', ');
}

// The full plan-writing prompt: format rules, the user's own situation,
// recent training, progress trends and the current plan (spec §4). Used
// both by "Kopioi AI:lle" (pasted into any chat) and in-app generation.
export async function buildPlanPrompt(userId: string): Promise<string> {
  const since = new Date(Date.now() - HISTORY_DAYS * DAY_MS);
  const [user, workouts, exercises, weights, progress, activePlan] = await Promise.all([
    UserModel.findById(userId).select('aiContext heightCm birthDate sex'),
    WorkoutModel.find({ userId, status: 'done', date: { $gte: since } }).sort({ date: 1 }),
    ExerciseModel.find().sort({ name: 1 }),
    WeightEntryModel.find({ userId, date: { $gte: new Date(Date.now() - 30 * DAY_MS) } }).sort({ date: 1 }),
    computeProgressSummary(userId),
    PlanModel.findOne({ userId, status: 'active' }),
  ]);
  const nameById = new Map(exercises.map((e) => [e._id.toString(), e.name]));
  const usedIds = new Set(workouts.flatMap((w) => w.entries.map((e) => e.exerciseId.toString())));

  const sections: string[] = [
    'Olet kokenut valmentaja. Kirjoita käyttäjälle seuraava treeniohjelma alla olevien tietojen perusteella.',
    FORMAT_SPEC,
    `Esimerkki:\n${EXAMPLE}`,
  ];

  if (user?.aiContext?.trim()) sections.push(`Käyttäjän oma kuvaus tilanteestaan (tärkein lähtötieto):\n${user.aiContext.trim()}`);

  const basics: string[] = [];
  if (user?.sex) basics.push(user.sex === 'male' ? 'mies' : 'nainen');
  if (user?.birthDate) basics.push(`${Math.floor((Date.now() - user.birthDate.getTime()) / (365.25 * DAY_MS))} v`);
  if (user?.heightCm) basics.push(`${user.heightCm} cm`);
  if (weights.length) {
    const last = weights[weights.length - 1].weightKg;
    const change = last - weights[0].weightKg;
    basics.push(`${String(last).replace('.', ',')} kg (30 pv muutos ${change >= 0 ? '+' : ''}${change.toFixed(1).replace('.', ',')} kg)`);
  }
  if (basics.length) sections.push(`Perustiedot: ${basics.join(', ')}`);

  const used = exercises.filter((e) => usedIds.has(e._id.toString()));
  const others = exercises.filter((e) => !usedIds.has(e._id.toString()));
  sections.push(
    `Käyttäjän liikelista (käytetyt viimeisen ${HISTORY_DAYS / 7} viikon aikana):\n` +
      used.map((e) => `- ${e.name} (${e.category})`).join('\n') +
      (others.length ? `\nMuut liikekannan liikkeet: ${others.map((e) => e.name).join(', ')}` : '')
  );

  sections.push(
    `Treenihistoria, viimeiset ${HISTORY_DAYS / 7} viikkoa (vanhin ensin):\n` +
      (workouts
        .map(
          (w) =>
            `${w.date.toISOString().slice(0, 10)} "${w.name || 'Treeni'}": ` +
            w.entries.map((e) => `${nameById.get(e.exerciseId.toString()) ?? '?'} ${fmtSets(e.sets)}`).join('; ')
        )
        .join('\n') || 'Ei treenejä.')
  );

  const trackable = progress.exercises.filter((e) => e.metric !== 'reps' && e.ratePerMonth !== null);
  if (trackable.length) {
    sections.push(
      `Kehitystrendit (arvioitu 1RM, %/kk, viimeiset 90 pv; kehonpainoliikkeet ovat ylläpitoa eivätkä ole mukana):\n` +
        trackable
          .map(
            (e) =>
              `- ${e.name}: ${e.ratePerMonth! > 0 ? '+' : ''}${e.ratePerMonth} %/kk, ${e.sessions} kertaa` +
              (e.sessionsSinceBest >= 3 ? `, ${e.sessionsSinceBest} kertaa ilman ennätystä (jumissa?)` : '')
          )
          .join('\n') +
        (progress.overallRatePerMonth !== null ? `\nKokonaiskehitys: ${progress.overallRatePerMonth} %/kk` : '')
    );
  }

  if (activePlan) {
    const weeks = Math.max(1, Math.ceil((Date.now() - activePlan.startedAt.getTime()) / (7 * DAY_MS)));
    const inPlan = workouts.filter((w) => w.date >= activePlan.startedAt).length;
    sections.push(
      `Nykyinen ohjelma (aloitettu ${activePlan.startedAt.toISOString().slice(0, 10)}, ${inPlan} treeniä ${weeks} viikossa):\n` +
        formatPlanText(activePlan.toObject() as unknown as ParsedPlan)
    );
  }

  sections.push('Vastaa pelkällä ohjelmatekstillä yllä olevassa muodossa.');
  return sections.join('\n\n');
}
