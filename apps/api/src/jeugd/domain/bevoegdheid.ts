import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { GEZAGSANTWOORDEN } from '../../personen/domain/gezag.js';
import { andereOuderNodig } from './andere-ouder.js';
import { leeftijdOp } from './leeftijd.js';

// R-039 De bevoegdheid om voor een kind te handelen (docs/context/jeugd/regels.md; ADR-0043).
// - B-057, BW art. 1:245 en 1:253i [F]: wie het gezag heeft, vertegenwoordigt het kind; samen, of alleen als er één
//   gezagsouder is.
// - B-067 [F]: de zes antwoorden van de BRP API.
// - B-058, UAVG art. 5 lid 4 [F]: vanaf twaalf oefent de jeugdige de AVG-rechten ook zelf uit.
// - B-071 [F]: bij gezag dat in onderzoek is, geeft de BRP API het gezag mét die aanduiding.
// - Dicht bij twijfel, en alleen kinderen onder de twaalf: eigen productregel [P] (JB4, JB6).
// Een blokkade gaat voor alles (V-J6). Ze maakt de uitkomst alleen strenger, en de ouder ziet er niets van.

/** Vanaf deze leeftijd steunt de route een kind niet meer (JB6). */
export const LEEFTIJDSGRENS = 12;

/** Wat de bron zei over dit kind, of dat ze niets zei. */
export const BRONANTWOORDEN = [...GEZAGSANTWOORDEN, 'bron niet bereikbaar'] as const;
export type Bronantwoord = (typeof BRONANTWOORDEN)[number];

export const BEVOEGDHEIDSUITKOMSTEN = ['bevoegd', 'niet bevoegd', 'niet ondersteund', 'bron niet bereikbaar'] as const;

export type Bevoegdheidsuitkomst = (typeof BEVOEGDHEIDSUITKOMSTEN)[number];

export interface Bevoegdheid {
  readonly regel: 'R-039';
  readonly uitkomst: Bevoegdheidsuitkomst;
  /** Is er voor het besluit een uitkomst over de andere ouder nodig (R-040)? Alleen bij gezamenlijk ouderlijk gezag. */
  readonly andereOuderNodig: boolean;
}

export interface Bevoegdheidsvraag {
  /** Legde een medewerker vast dat deze ouder voor dit kind niet mag handelen? */
  readonly geblokkeerd: boolean;
  readonly antwoord: Bronantwoord;
  /** Noemt de bron deze ouder als gezagsdrager? */
  readonly ouderHeeftGezag: boolean;
  /** Zegt de bron dat dit gezag in onderzoek is? Dat telt als twijfel, wat het antwoord ook is. */
  readonly inOnderzoek: boolean;
  readonly geboortedatum: Kalenderdatum;
  /** De dag van de handeling. */
  readonly dag: Kalenderdatum;
}

export function toetsBevoegdheid(vraag: Bevoegdheidsvraag): Bevoegdheid {
  const { geblokkeerd, antwoord, ouderHeeftGezag, inOnderzoek, geboortedatum, dag } = vraag;
  const uitkomst = (u: Bevoegdheidsuitkomst, andereOuderNodig = false): Bevoegdheid => ({
    regel: 'R-039',
    uitkomst: u,
    andereOuderNodig,
  });
  if (geblokkeerd) return uitkomst('niet bevoegd');
  if (antwoord === 'bron niet bereikbaar') return uitkomst('bron niet bereikbaar');
  if (leeftijdOp(geboortedatum, dag) >= LEEFTIJDSGRENS) return uitkomst('niet ondersteund');
  if (inOnderzoek || !ouderHeeftGezag) return uitkomst('niet bevoegd');
  if (antwoord === 'eenhoofdig ouderlijk gezag') return uitkomst('bevoegd');
  if (andereOuderNodig(antwoord)) return uitkomst('bevoegd', true);
  return uitkomst('niet bevoegd');
}
