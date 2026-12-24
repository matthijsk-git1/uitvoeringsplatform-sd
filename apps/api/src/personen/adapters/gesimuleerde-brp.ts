import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp, BrpPersoon } from '../application/brp.js';
import type { Bsn } from '../domain/koppelen.js';
import { GEMEENTECODES, NAAMGENOTEN, type Testinwoner, TESTINWONERS, TESTKINDEREN } from './testinwoners.js';

/**
 * Gesimuleerde BRP (ADR-0025, optie 2A): een vaste set gefingeerde personen per gemeente. Tests geven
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

/** Wat de BRP over een testinwoner geeft: naam, geslacht, geboortedatum en adres; niet zijn herkomst in de testset. */
export const alsBrpPersoon = (inwoner: Testinwoner): BrpPersoon => ({
  voornamen: inwoner.voornamen,
  achternaam: inwoner.achternaam,
  ...(inwoner.voorvoegsel === undefined ? {} : { voorvoegsel: inwoner.voorvoegsel }),
  geslachtsnaam: inwoner.geslachtsnaam,
  geslacht: inwoner.geslacht,
  geboortedatum: inwoner.geboortedatum,
  straat: inwoner.straat,
  huisnummer: inwoner.huisnummer,
  huisnummerGetal: inwoner.huisnummerGetal,
  ...(inwoner.huisletter === undefined ? {} : { huisletter: inwoner.huisletter }),
  postcode: inwoner.postcode,
  woonplaats: inwoner.woonplaats,
});

// De vaste set van de PoC: per gemeente de personen uit `testinwoners.ts` die in de testset van RvIG (B-030) onder de
// gemeentecode van die gemeente staan ingeschreven, op hun BSN (ADR-0025, aanvulling 2026-12-02). De echte BRP is
// landelijk; deze kent per gemeente alleen de eigen personen. De nummers en de personen staan alleen in de tabel;
// dezelfde accounts en nummers staan in de realms (infra/keycloak/realms).
export const SYNTHETISCHE_BRP: Readonly<Record<string, Readonly<Record<string, BrpPersoon>>>> = Object.fromEntries(
  Object.entries(GEMEENTECODES).map(([gemeente, code]) => [
    gemeente,
    Object.fromEntries(
      [TESTINWONERS, NAAMGENOTEN, TESTKINDEREN]
        .flatMap((groep) => Object.values<Testinwoner>(groep))
        .filter((inwoner) => inwoner.gemeentecode === code)
        .map((inwoner) => [inwoner.bsn, alsBrpPersoon(inwoner)]),
    ),
  ]),
);
