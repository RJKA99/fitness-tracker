// Matching plan-text exercise names to the catalog for the import preview.
// Exact (case/space-insensitive) and saved aliases resolve automatically;
// anything else only gets *suggestions* the user must confirm — a fuzzy
// match is never applied on its own.

export const normalizeExerciseName = (name: string) =>
  name.trim().toLocaleLowerCase('fi').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ');

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

// 0..1 — the better of character-level similarity and shared-word overlap,
// so both typos ("Hakc squat") and reordered/extra words ("Lat pulldown"
// vs "Lat pulldown machine") score well.
export function nameSimilarity(a: string, b: string): number {
  const na = normalizeExerciseName(a);
  const nb = normalizeExerciseName(b);
  if (na === nb) return 1;
  const chars = 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
  const ta = new Set(na.split(' '));
  const tb = new Set(nb.split(' '));
  const shared = [...ta].filter((t) => tb.has(t)).length;
  const words = shared / Math.max(ta.size, tb.size);
  return Math.max(chars, words);
}

export type MatchStatus = 'exact' | 'alias' | 'suggest' | 'new';

export interface ExerciseMatch {
  name: string;
  status: MatchStatus;
  exerciseId?: string;
  suggestions: { exerciseId: string; name: string }[];
  guessedCategory: string;
}

const SUGGEST_THRESHOLD = 0.55;

export function matchExercise(
  name: string,
  target: { minutes?: number; weightKg?: number },
  catalog: { _id: string; name: string }[],
  aliases: Map<string, string>
): ExerciseMatch {
  const norm = normalizeExerciseName(name);
  const guessedCategory = target.minutes !== undefined ? 'cardio' : target.weightKg === undefined ? 'bodyweight' : 'other';
  const exact = catalog.find((e) => normalizeExerciseName(e.name) === norm);
  if (exact) return { name, status: 'exact', exerciseId: exact._id, suggestions: [], guessedCategory };
  const aliasId = aliases.get(norm);
  if (aliasId && catalog.some((e) => e._id === aliasId)) {
    return { name, status: 'alias', exerciseId: aliasId, suggestions: [], guessedCategory };
  }
  const suggestions = catalog
    .map((e) => ({ exerciseId: e._id, name: e.name, score: nameSimilarity(name, e.name) }))
    .filter((s) => s.score >= SUGGEST_THRESHOLD)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ exerciseId, name }) => ({ exerciseId, name }));
  return { name, status: suggestions.length ? 'suggest' : 'new', suggestions, guessedCategory };
}
