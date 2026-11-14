// "Huomioi oma tilanteesi (päivitetty 3 pv sitten)" under AI answers, so a
// stale "Oma tilanne" text is noticed. Null when no text was used.
export function aiContextNote(updatedAt: string | null | undefined): string | null {
  if (!updatedAt) return null;
  const days = Math.floor((Date.now() - new Date(updatedAt).getTime()) / 86_400_000);
  const ago = days <= 0 ? 'tänään' : days === 1 ? 'eilen' : `${days} pv sitten`;
  return `Huomioi oma tilanteesi (päivitetty ${ago})`;
}
