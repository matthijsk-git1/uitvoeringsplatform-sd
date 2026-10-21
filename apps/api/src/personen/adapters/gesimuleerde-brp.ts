import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp, BrpPersoon } from '../application/brp.js';
import type { Bsn } from '../domain/koppelen.js';

/**
 * Gesimuleerde BRP (ADR-0025, optie 2A): een vaste set synthetische personen per gemeente. Tests geven
 * hun eigen set mee. Geen netwerk, geen echte gegevens.
 */
export class GesimuleerdeBrp implements Brp {
  readonly #personen: ReadonlyMap<string, ReadonlyMap<string, BrpPersoon>>;

  constructor(personen: Readonly<Record<string, Readonly<Record<string, BrpPersoon>>>>) {
    this.#personen = new Map(
      Object.entries(personen).map(([gemeente, perBsn]) => [gemeente, new Map(Object.entries(perBsn))]),
    );
  }

  async bevraag(gemeente: GemeenteId, bsn: Bsn): Promise<BrpPersoon | undefined> {
    return this.#personen.get(gemeente)?.get(bsn);
  }
}

// [Q] V11: synthetische nummers die de elfproef niet halen [A], tot de officiële test-BSN's in het
// bronregister staan. Dezelfde nummers staan bij de testinwoners in de realms (infra/keycloak/realms).
export const SYNTHETISCHE_BRP: Readonly<Record<string, Readonly<Record<string, BrpPersoon>>>> = {
  vlietdorp: {
    '111111111': {
      voornamen: 'Sam',
      achternaam: 'Jansen',
      geboortedatum: '1985-02-14',
      straat: 'Voorbeeldstraat',
      huisnummer: '7',
      postcode: '0000 ZZ',
      woonplaats: 'Vlietdorp',
    },
    '222222222': {
      voornamen: 'Noor',
      achternaam: 'Meijer',
      geboortedatum: '1988-04-12',
      straat: 'Voorbeeldstraat',
      huisnummer: '12',
      postcode: '0000 ZZ',
      woonplaats: 'Vlietdorp',
    },
  },
  heuvelstad: {
    '333333333': {
      voornamen: 'Lotte',
      achternaam: 'de Vries',
      geboortedatum: '1979-09-30',
      straat: 'Proefweg',
      huisnummer: '3',
      postcode: '0000 XX',
      woonplaats: 'Heuvelstad',
    },
  },
};
