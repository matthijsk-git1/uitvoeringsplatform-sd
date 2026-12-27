import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { GEZAGSANTWOORDEN } from '../../personen/domain/gezag.js';
import { andereOuderNodig } from './andere-ouder.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';

// R-039 De bevoegdheid om voor een kind te handelen (docs/context/jeugd/regels.md; ADR-0043).
// - B-057, BW art. 1:245 en 1:253i [F]: wie het gezag heeft, vertegenwoordigt het kind; samen, of alleen als er één
//   gezagsouder is.
// - B-067 [F]: de zes antwoorden van de BRP API.
// - B-058, UAVG art. 5 lid 4 [F]: vanaf twaalf oefent de jeugdige de AVG-rechten ook zelf uit.
// - B-071 [F]: bij gezag dat in onderzoek is, geeft de BRP API het gezag mét die aanduiding.
// - Dicht bij twijfel, en in het portaal alleen kinderen onder de twaalf: eigen productregel [P] (JB4, JB6).
// Twee toetsen. `toetsBevoegdheid` gaat over wat de ouder in het portaal ziet of doet, en over de mail daarover. `toetsGezag` gaat over
// wat de gemeente aan de ouder toekent, per post stuurt en aan de aanbieder doorgeeft: daar telt alleen het gezag, en dat houdt
// niet op bij twaalf (AUD-002).
// Een blokkade gaat voor alles (V-J6). Ze maakt de uitkomst alleen strenger, en de ouder ziet er niets van.

/** Vanaf deze leeftijd steunt het portaal een kind niet meer (JB6). */
export const LEEFTIJDSGRENS = 12;

/** Wat de bron zei over dit kind, of dat ze niets zei. */
export const BRONANTWOORDEN = [...GEZAGSANTWOORDEN, 'bron niet bereikbaar'] as const;
export type Bronantwoord = (typeof BRONANTWOORDEN)[number];

export const BEVOEGDHEIDSUITKOMSTEN = ['bevoegd', 'niet bevoegd', 'niet ondersteund', 'bron niet bereikbaar'] as const;

export type Bevoegdheidsuitkomst = (typeof BEVOEGDHEIDSUITKOMSTEN)[number];
export type Gezagsuitkomst = Exclude<Bevoegdheidsuitkomst, 'niet ondersteund'>;

export interface Bevoegdheid<Uitkomst extends Bevoegdheidsuitkomst = Bevoegdheidsuitkomst> {
  readonly regel: 'R-039';
  readonly uitkomst: Uitkomst;
  /** Is er voor het besluit een uitkomst over de andere ouder nodig (R-040)? Alleen bij gezamenlijk ouderlijk gezag. */
  readonly andereOuderNodig: boolean;
}

export interface Gezagsvraag {
  /** Legde een medewerker vast dat deze ouder voor dit kind niet mag handelen? */
  readonly geblokkeerd: boolean;
  readonly antwoord: Bronantwoord;
  /** Noemt de bron deze ouder als gezagsdrager? */
  readonly ouderHeeftGezag: boolean;
  /** Zegt de bron dat dit gezag in onderzoek is? Dat telt als twijfel, wat het antwoord ook is. */
  readonly inOnderzoek: boolean;
}

export interface Bevoegdheidsvraag extends Gezagsvraag {
  readonly geboortedatum: Kalenderdatum;
  /** De dag van de handeling. */
  readonly dag: Kalenderdatum;
}

/** Een handeling van de gemeente: heeft deze ouder nu het gezag? */
export function toetsGezag(vraag: Gezagsvraag): Bevoegdheid<Gezagsuitkomst> {
  const { geblokkeerd, antwoord, ouderHeeftGezag, inOnderzoek } = vraag;
  const uitkomst = (u: Gezagsuitkomst, andereOuderNodig = false): Bevoegdheid<Gezagsuitkomst> => ({
    regel: 'R-039',
    uitkomst: u,
    andereOuderNodig,
  });
  if (geblokkeerd) return uitkomst('niet bevoegd');
  if (antwoord === 'bron niet bereikbaar') return uitkomst('bron niet bereikbaar');
  if (inOnderzoek || !ouderHeeftGezag) return uitkomst('niet bevoegd');
  if (antwoord === 'eenhoofdig ouderlijk gezag') return uitkomst('bevoegd');
  if (andereOuderNodig(antwoord)) return uitkomst('bevoegd', true);
  return uitkomst('niet bevoegd');
}

/** Een handeling in het portaal, of een mail daarover. */
export function toetsBevoegdheid(vraag: Bevoegdheidsvraag): Bevoegdheid {
  const { geblokkeerd, antwoord, geboortedatum, dag } = vraag;
  // Een blokkade en een bron die zwijgt gaan voor de leeftijd.
  const leeftijdTelt = !geblokkeerd && antwoord !== 'bron niet bereikbaar';
  if (leeftijdTelt && leeftijdOp(geboortedatum, dag) >= LEEFTIJDSGRENS) {
    return { regel: 'R-039', uitkomst: 'niet ondersteund', andereOuderNodig: false };
  }
  return toetsGezag(vraag);
}
