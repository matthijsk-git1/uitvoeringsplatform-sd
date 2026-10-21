import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../domain/koppelen.js';

// Poort naar de BRP (ADR-0025, optie 2A). Eén vraag: naam, geboortedatum en adres bij een BSN. Het
// contract is ons eigen contract; een echte bevraging vervangt alleen de adapter (ADR-0001).

/** Wat de BRP over een persoon geeft; synthetisch in de gesimuleerde adapter. */
export interface BrpPersoon {
  readonly voornamen: string;
  readonly achternaam: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string;
  readonly huisnummer: string;
  readonly postcode: string;
  readonly woonplaats: string;
}

export interface Brp {
  /** undefined als de BRP geen persoon met dit BSN kent. */
  bevraag(gemeente: GemeenteId, bsn: Bsn): Promise<BrpPersoon | undefined>;
}
