// R-039 Een blokkade (docs/context/jeugd/regels.md; JB4 [P]): een medewerker legt vast dat deze ouder voor dit kind niet
// mag handelen, wat de bron ook zegt. Een medewerker maakt het antwoord van de bron alleen strenger, nooit ruimer.

/** Waarom er een blokkade is [P]. Een vaste lijst: geen vrije tekst over een ouder. */
export const BLOKKADEREDENEN = ['uitspraak nog niet in de bron', 'onduidelijk wie het gezag heeft'] as const;

export type Blokkadereden = (typeof BLOKKADEREDENEN)[number];

/** De blokkade die nu geldt. */
export interface Blokkade {
  readonly reden: Blokkadereden;
  /** ISO-tijdstip. */
  readonly sinds: string;
}

export type Blokkadefout = 'reden ontbreekt' | 'onbekende reden';

export function toetsBlokkade(
  reden: string,
): { readonly geldig: true; readonly reden: Blokkadereden } | { readonly geldig: false; readonly fout: Blokkadefout } {
  if (reden === '') return { geldig: false, fout: 'reden ontbreekt' };
  const bekend = BLOKKADEREDENEN.find((r) => r === reden);
  return bekend === undefined ? { geldig: false, fout: 'onbekende reden' } : { geldig: true, reden: bekend };
}
