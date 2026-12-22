import type { AndereOuderUitkomst } from './andere-ouder.js';
import { LEEFTIJDSGRENS } from './bevoegdheid.js';

// R-039 en R-040 De taken van de jeugdconsulent (docs/context/jeugd/regels.md). Een taak volgt uit wat er is vastgelegd en
// staat nergens opgeslagen (ADR-0029): hoogstens één per soort, ze horen vanzelf bij wie de zaak nu heeft (V-J11), en ze
// verdwijnen zodra er is gedaan wat nodig was. [P] De taak `bevoegdheid veranderd` komt bij het vaststellen (J6).

export type Jeugdtaak = 'andere ouder' | 'kind twaalf geworden';

export function openTaken(zaak: {
  /** Heeft volgens het laatste antwoord van de bron ook een andere ouder het gezag? */
  readonly andereOuderNodig: boolean;
  readonly laatsteUitkomst: AndereOuderUitkomst | undefined;
  /** Null als de geboortedatum niet bekend is. */
  readonly leeftijd: number | null;
}): Jeugdtaak[] {
  const taken: Jeugdtaak[] = [];
  const { andereOuderNodig, laatsteUitkomst, leeftijd } = zaak;
  if (andereOuderNodig && (laatsteUitkomst === 'bezwaar' || laatsteUitkomst === 'niet bereikt')) {
    taken.push('andere ouder');
  }
  if (leeftijd !== null && leeftijd >= LEEFTIJDSGRENS) taken.push('kind twaalf geworden');
  return taken;
}
