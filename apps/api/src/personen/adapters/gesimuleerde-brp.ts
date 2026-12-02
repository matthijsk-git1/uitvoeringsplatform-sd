import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp, BrpPersoon } from '../application/brp.js';
import type { Bsn } from '../domain/koppelen.js';
import { type Testinwoner, TESTINWONERS } from './testinwoners.js';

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

// De vaste set van de PoC: per gemeente de testinwoners uit `testinwoners.ts`, op hun BSN. De nummers en de personen
// staan alleen daar; dezelfde accounts en nummers staan in de realms (infra/keycloak/realms).
export const SYNTHETISCHE_BRP: Readonly<Record<string, Readonly<Record<string, BrpPersoon>>>> = (() => {
  const perGemeente: Record<string, Record<string, BrpPersoon>> = {};
  for (const { gemeente, bsn, ...persoon } of Object.values<Testinwoner>(TESTINWONERS)) {
    (perGemeente[gemeente] ??= {})[bsn] = persoon;
  }
  return perGemeente;
})();
