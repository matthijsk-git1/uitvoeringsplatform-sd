import type { Letter } from '../domain/verslag.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';

// Waarom een verslag of een nieuwe versie niet wordt verstrekt (R-014, R-017; ADR-0028, aanvulling
// 2026-11-14). Productkeuze van Matthijs (besluit 1, 2026-11-14), geen wettelijke eis: een 422 van verstrekken
// en van verwerken noemt naast de zin in `message` de reden als vaste waarde, en bij een leeg onderwerp de lege
// letters. Zo hoeft geen scherm of test de zin te ontleden. Het zijn dezelfde weigeringen als daarvoor; de
// reden zegt niets wat de zin niet al zei. Een weigering van toegang (404) en al verstrekt of al afgehandeld
// (409) krijgen geen reden.
// - `geen verslag`: er is nog geen concept (alleen verstrekken);
// - `leeg onderwerp`: een of meer van de zeven onderwerpen zijn leeg, met `leeg` (R-014, punt 5);
// - `geen instemming`: de cliënt stemde niet in met berichten via het portaal (B-007 art. 2:8, punt 18);
// - `ongeldig onderwerp`: de onderwerpen in het verzoek kloppen niet, R-012 (alleen verwerken); met `onderwerp`, de
//   letter van het onderwerp dat niet klopt, behalve bij een onbekende letter (aanvulling 2026-12-04, #256);
// - `geen wijziging`: de nieuwe versie is gelijk aan de laatste (alleen verwerken, R-017).

export type RedenNietVerstrekt =
  'geen verslag' | 'leeg onderwerp' | 'geen instemming' | 'ongeldig onderwerp' | 'geen wijziging';

/** De reden zoals hij in het antwoord komt; `leeg` alleen bij een leeg onderwerp, `onderwerp` alleen bij een ongeldig. */
export type Weigering =
  | { readonly reden: 'leeg onderwerp'; readonly leeg: readonly Letter[] }
  | { readonly reden: 'ongeldig onderwerp'; readonly onderwerp?: Letter }
  | { readonly reden: Exclude<RedenNietVerstrekt, 'leeg onderwerp' | 'ongeldig onderwerp'> };

/** Een invoerfout (422) bij verstrekken of verwerken, met de reden als veld. `message` blijft de zin. */
export class NietVerstrekt extends OngeldigeInvoer {
  constructor(
    fout: string,
    readonly weigering: Weigering,
  ) {
    super(fout);
    this.name = 'NietVerstrekt';
  }
}

/** Zonder instemming van de cliënt met het portaal; dezelfde zin en reden bij verstrekken en verwerken. */
export const geenInstemming = (): NietVerstrekt =>
  new NietVerstrekt('verstrekken per post is nog niet mogelijk', { reden: 'geen instemming' });
