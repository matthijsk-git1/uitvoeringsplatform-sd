import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Gezagsantwoord } from '../../personen/domain/gezag.js';
import { leeftijdOp } from './leeftijd.js';

// R-039 De bevoegdheid om voor een kind te handelen (docs/context/jeugd/regels.md; ADR-0043).
// - B-057, BW art. 1:245 en 1:253i [F]: wie het gezag heeft, vertegenwoordigt het kind; samen, of alleen als er één
//   gezagsouder is.
// - B-067 [F]: de zes antwoorden van de BRP API.
// - B-058, UAVG art. 5 lid 4 [F]: vanaf twaalf oefent de jeugdige de AVG-rechten ook zelf uit.
// - Dicht bij twijfel, en alleen kinderen onder de twaalf: eigen productregel [P] (JB4, JB6).
// De blokkade (stap 1 van de regel) komt in stap J5; ze maakt de uitkomst alleen strenger.

/** Vanaf deze leeftijd steunt de route een kind niet meer (JB6). */
export const LEEFTIJDSGRENS = 12;

/** Wat de bron zei over dit kind, of dat ze niets zei. */
export type Bronantwoord = Gezagsantwoord | 'bron niet bereikbaar';

export const BEVOEGDHEIDSUITKOMSTEN = ['bevoegd', 'niet bevoegd', 'niet ondersteund', 'bron niet bereikbaar'] as const;

export type Bevoegdheidsuitkomst = (typeof BEVOEGDHEIDSUITKOMSTEN)[number];

export interface Bevoegdheid {
  readonly regel: 'R-039';
  readonly uitkomst: Bevoegdheidsuitkomst;
  /** Is er voor het besluit een uitkomst over de andere ouder nodig (R-040)? Alleen bij gezamenlijk ouderlijk gezag. */
  readonly andereOuderNodig: boolean;
}

export interface Bevoegdheidsvraag {
  readonly antwoord: Bronantwoord;
  /** Noemt de bron deze ouder als gezagsdrager? */
  readonly ouderHeeftGezag: boolean;
  readonly geboortedatum: Kalenderdatum;
  /** De dag van de handeling. */
  readonly dag: Kalenderdatum;
}

export function toetsBevoegdheid({ antwoord, ouderHeeftGezag, geboortedatum, dag }: Bevoegdheidsvraag): Bevoegdheid {
  const uitkomst = (u: Bevoegdheidsuitkomst, andereOuderNodig = false): Bevoegdheid => ({
    regel: 'R-039',
    uitkomst: u,
    andereOuderNodig,
  });
  if (antwoord === 'bron niet bereikbaar') return uitkomst('bron niet bereikbaar');
  if (leeftijdOp(geboortedatum, dag) >= LEEFTIJDSGRENS) return uitkomst('niet ondersteund');
  if (!ouderHeeftGezag) return uitkomst('niet bevoegd');
  if (antwoord === 'eenhoofdig ouderlijk gezag') return uitkomst('bevoegd');
  if (antwoord === 'gezamenlijk ouderlijk gezag') return uitkomst('bevoegd', true);
  return uitkomst('niet bevoegd');
}
