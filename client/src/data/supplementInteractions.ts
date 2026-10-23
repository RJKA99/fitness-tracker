// Static, hand-written pairwise interaction/timing notes between commonly
// logged supplements — chemistry, not a correlation claim from personal
// data, so it's trustworthy in a way an AI-inferred pattern over a handful
// of logged days wouldn't be. No runtime lookups; matched against whatever
// was actually logged today via findSupplementInfo's name/alias matching.
import { findSupplementInfo } from './supplements';

export interface SupplementInteraction {
  a: string; // canonical SupplementInfo.name
  b: string;
  note: string;
}

export const SUPPLEMENT_INTERACTIONS: SupplementInteraction[] = [
  {
    a: 'Kalsium',
    b: 'Rauta',
    note: 'Kalsium ja rauta kilpailevat samasta imeytymisreitistä — jos otat molempia, kannattaa ottaa eri aikaan päivästä.',
  },
  {
    a: 'Kalsium',
    b: 'Sinkki',
    note: 'Suuret kalsiumannokset voivat heikentää sinkin imeytymistä samanaikaisesti otettuna.',
  },
  {
    a: 'Kalsium',
    b: 'Magnesium',
    note: 'Kilpailevat osittain samasta imeytymisreitistä suurina annoksina, mutta tavanomaisilla määrillä ei yleensä merkittävää haittaa.',
  },
  {
    a: 'C-vitamiini',
    b: 'Rauta',
    note: 'Hyvä yhdistelmä — C-vitamiini parantaa kasviperäisen raudan imeytymistä, ei ongelma.',
  },
  {
    a: 'Rauta',
    b: 'Sinkki',
    note: 'Suuret annokset kilpailevat imeytymisestä samanaikaisesti otettuna — eri ajankohta auttaa.',
  },
  {
    a: 'Melatoniini',
    b: 'Kofeiini',
    note: 'Kofeiini voi heikentää melatoniinin unta edistävää vaikutusta — kannattaa välttää lähellä nukkumaanmenoa.',
  },
  {
    a: 'Sinkki',
    b: 'Seleeni',
    note: 'Ei tunnettua merkittävää yhteisvaikutusta — molemmat voi ottaa samaan aikaan.',
  },
];

export function findInteractionsForLoggedNames(names: string[]): SupplementInteraction[] {
  const canonical = Array.from(
    new Set(names.map((n) => findSupplementInfo(n)?.name).filter((x): x is string => Boolean(x)))
  );
  const matches: SupplementInteraction[] = [];
  for (let i = 0; i < canonical.length; i++) {
    for (let j = i + 1; j < canonical.length; j++) {
      const hit = SUPPLEMENT_INTERACTIONS.find(
        (x) =>
          (x.a === canonical[i] && x.b === canonical[j]) || (x.a === canonical[j] && x.b === canonical[i])
      );
      if (hit) matches.push(hit);
    }
  }
  return matches;
}
