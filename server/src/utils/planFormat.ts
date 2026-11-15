// The plain-text workout plan format (docs/workout-plans-spec.md §3): what
// the AI is asked to write, what the user pastes in, and what an active plan
// exports back to. Parsing is strict on purpose — it never guesses a fix,
// it reports the line instead, so the import preview shows exactly what
// was understood.

export interface PlanTarget {
  sets: number;
  repsMin?: number;
  repsMax?: number;
  weightKg?: number;
  minutes?: number;
}

export interface ParsedPlanExercise extends PlanTarget {
  name: string;
  core: boolean;
  note?: string;
  line: number;
}

export interface ParsedPlanWorkout {
  name: string;
  note?: string;
  exercises: ParsedPlanExercise[];
  line: number;
}

export interface ParsedPlan {
  name: string;
  durationWeeks?: number;
  pace?: { min: number; max: number };
  notes: { key: string; value: string }[];
  workouts: ParsedPlanWorkout[];
}

export interface PlanParseError {
  line: number;
  message: string;
}

export const PLAN_LIMITS = { workouts: 8, exercisesPerWorkout: 12, sets: 10, reps: 100, weightKg: 500, minutes: 180 };

const num = (s: string) => Number(s.replace(',', '.'));
const RANGE_DASH = '[-–—]';

// "3 × 8–10 @ 80 kg", "5 x 5 @ 22,5kg", "3 × 15–20", "30 min" — with an
// optional trailing "(note)". Returns an error message instead on mismatch.
export function parseTarget(raw: string): { target: PlanTarget; note?: string } | { error: string } {
  let text = raw.trim();
  let note: string | undefined;
  const noteMatch = text.match(/\(([^()]*)\)\s*$/);
  if (noteMatch) {
    note = noteMatch[1].trim() || undefined;
    text = text.slice(0, noteMatch.index).trim();
  }

  const cardio = text.match(/^(\d+(?:[.,]\d+)?)\s*min$/i);
  if (cardio) {
    const minutes = num(cardio[1]);
    if (minutes < 1 || minutes > PLAN_LIMITS.minutes) return { error: `minuutit pitää olla 1–${PLAN_LIMITS.minutes}` };
    return { target: { sets: 1, minutes }, note };
  }

  const strength = text.match(
    new RegExp(`^(\\d+)\\s*[x×X]\\s*(\\d+)(?:\\s*${RANGE_DASH}\\s*(\\d+))?(?:\\s*@\\s*(\\d+(?:[.,]\\d+)?)\\s*kg)?$`)
  );
  if (!strength) {
    return { error: 'tavoitetta ei tunnistettu — odotettiin esim. 3 × 8–10 @ 80 kg, 3 × 15–20 tai 30 min' };
  }
  const sets = Number(strength[1]);
  const repsMin = Number(strength[2]);
  const repsMax = strength[3] !== undefined ? Number(strength[3]) : repsMin;
  const weightKg = strength[4] !== undefined ? num(strength[4]) : undefined;
  if (sets < 1 || sets > PLAN_LIMITS.sets) return { error: `sarjoja pitää olla 1–${PLAN_LIMITS.sets}` };
  if (repsMin < 1 || repsMax > PLAN_LIMITS.reps || repsMin > repsMax) {
    return { error: `toistojen pitää olla 1–${PLAN_LIMITS.reps} ja alaraja ≤ yläraja` };
  }
  if (weightKg !== undefined && (weightKg < 0 || weightKg > PLAN_LIMITS.weightKg)) {
    return { error: `painon pitää olla 0–${PLAN_LIMITS.weightKg} kg` };
  }
  return { target: { sets, repsMin, repsMax, ...(weightKg !== undefined ? { weightKg } : {}) }, note };
}

export function parsePlanText(text: string): { plan: ParsedPlan | null; errors: PlanParseError[] } {
  const errors: PlanParseError[] = [];
  const err = (line: number, message: string) => errors.push({ line, message: `Rivi ${line}: ${message}` });

  let plan: ParsedPlan | null = null;
  let workout: ParsedPlanWorkout | null = null;
  let lastExercise: ParsedPlanExercise | null = null;

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const line = lines[i].trim();
    // Blank lines, comments, and the ``` fences an AI chat often wraps output in.
    if (!line || line.startsWith('//') || line.startsWith('```')) continue;

    if (!plan) {
      const title = line.match(/^#\s+(.+)$/);
      if (!title) {
        err(lineNo, 'ensimmäisen rivin pitää olla ohjelman nimi, esim. "# Kevät 2027"');
        return { plan: null, errors };
      }
      plan = { name: title[1].trim(), notes: [], workouts: [] };
      continue;
    }

    const workoutHeading = line.match(/^##\s+(.+)$/);
    if (workoutHeading) {
      const name = workoutHeading[1].trim();
      if (plan.workouts.some((w) => w.name.toLocaleLowerCase('fi') === name.toLocaleLowerCase('fi'))) {
        err(lineNo, `treeni "${name}" on jo ohjelmassa`);
      }
      workout = { name, exercises: [], line: lineNo };
      plan.workouts.push(workout);
      lastExercise = null;
      continue;
    }
    if (line.startsWith('#')) {
      err(lineNo, 'ohjelman nimi voi olla vain kerran — treenin otsikko alkaa "## "');
      continue;
    }

    if (line.startsWith('>')) {
      const note = line.slice(1).trim();
      if (lastExercise) lastExercise.note = [lastExercise.note, note].filter(Boolean).join(' · ');
      else if (workout) workout.note = [workout.note, note].filter(Boolean).join(' · ');
      else plan.notes.push({ key: 'Huom', value: note });
      continue;
    }

    const exercise = line.match(/^([*-])\s*(.+)$/);
    if (exercise) {
      if (!workout) {
        err(lineNo, 'liike ennen ensimmäistä treeniä — lisää yläpuolelle esim. "## Jalkatreeni 1"');
        continue;
      }
      const body = exercise[2];
      const colon = body.lastIndexOf(':');
      if (colon <= 0) {
        err(lineNo, 'liikkeen nimen ja tavoitteen väliin tarvitaan kaksoispiste, esim. "* Hack squat: 3 × 8–10 @ 80 kg"');
        continue;
      }
      const name = body.slice(0, colon).trim();
      const parsed = parseTarget(body.slice(colon + 1));
      if ('error' in parsed) {
        err(lineNo, parsed.error);
        continue;
      }
      lastExercise = {
        name,
        core: exercise[1] === '*',
        ...parsed.target,
        ...(parsed.note ? { note: parsed.note } : {}),
        line: lineNo,
      };
      workout.exercises.push(lastExercise);
      continue;
    }

    const header = line.match(/^([^:]+):\s*(.+)$/);
    if (header && !workout) {
      const key = header[1].trim();
      const value = header[2].trim();
      const lower = key.toLocaleLowerCase('fi');
      if (lower === 'kesto') {
        const weeks = value.match(/^(\d+)/);
        if (!weeks || Number(weeks[1]) < 1 || Number(weeks[1]) > 26) err(lineNo, 'keston pitää olla 1–26 viikkoa');
        else plan.durationWeeks = Number(weeks[1]);
      } else if (lower === 'tahti') {
        const pace = value.match(new RegExp(`^(\\d+)(?:\\s*${RANGE_DASH}\\s*(\\d+))?`));
        if (!pace) err(lineNo, 'tahti muodossa "4–6 treeniä / vko"');
        else plan.pace = { min: Number(pace[1]), max: Number(pace[2] ?? pace[1]) };
      } else {
        plan.notes.push({ key, value });
      }
      continue;
    }

    err(lineNo, 'riviä ei tunnistettu — liikerivi alkaa "* " (ydinliike) tai "- " (valinnainen)');
  }

  if (!plan) {
    errors.push({ line: 1, message: 'Ohjelma on tyhjä' });
    return { plan: null, errors };
  }
  if (plan.workouts.length === 0) errors.push({ line: 1, message: 'Ohjelmassa ei ole yhtään treeniä ("## Nimi")' });
  if (plan.workouts.length > PLAN_LIMITS.workouts) {
    errors.push({ line: plan.workouts[PLAN_LIMITS.workouts].line, message: `Enintään ${PLAN_LIMITS.workouts} treeniä` });
  }
  for (const w of plan.workouts) {
    if (w.exercises.length === 0) err(w.line, `treenissä "${w.name}" ei ole liikkeitä`);
    else if (w.exercises.length > PLAN_LIMITS.exercisesPerWorkout) {
      err(w.line, `treenissä "${w.name}" on yli ${PLAN_LIMITS.exercisesPerWorkout} liikettä`);
    } else if (!w.exercises.some((e) => e.core)) {
      err(w.line, `treenissä "${w.name}" pitää olla ainakin yksi ydinliike ("* ")`);
    }
  }
  return { plan, errors };
}

const fmtNum = (n: number) => String(n).replace('.', ',');

export function formatTarget(t: PlanTarget): string {
  if (t.minutes !== undefined) return `${fmtNum(t.minutes)} min`;
  const reps = t.repsMin === t.repsMax || t.repsMax === undefined ? `${t.repsMin}` : `${t.repsMin}–${t.repsMax}`;
  return `${t.sets} × ${reps}${t.weightKg !== undefined ? ` @ ${fmtNum(t.weightKg)} kg` : ''}`;
}

// Back to the text format — used for export, so a plan round-trips.
export function formatPlanText(plan: ParsedPlan): string {
  const out: string[] = [`# ${plan.name}`];
  if (plan.durationWeeks) out.push(`Kesto: ${plan.durationWeeks} viikkoa`);
  if (plan.pace) out.push(`Tahti: ${plan.pace.min === plan.pace.max ? plan.pace.min : `${plan.pace.min}–${plan.pace.max}`} treeniä / vko`);
  for (const n of plan.notes) out.push(`${n.key}: ${n.value}`);
  for (const w of plan.workouts) {
    out.push('', `## ${w.name}`);
    if (w.note) out.push(`> ${w.note}`);
    for (const e of w.exercises) {
      out.push(`${e.core ? '*' : '-'} ${e.name}: ${formatTarget(e)}`);
      if (e.note) out.push(`> ${e.note}`);
    }
  }
  return out.join('\n') + '\n';
}
