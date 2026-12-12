import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../domain/koppelen.js';

// Poort naar de BRP (ADR-0025, optie 2A). Eén vraag: naam, geboortedatum en adres bij een BSN. Het
// contract is ons eigen contract; een echte bevraging vervangt alleen de adapter (ADR-0001).
//
// Sinds 2026-12-12 geeft het contract ook het geslacht, het voorvoegsel los van de geslachtsnaam en het huisnummer
// als getal met een losse huisletter (ADR-0025, aanvulling 2026-12-12): het toewijzingsbericht voor de aanbieder
// vraagt die delen apart (R-031 in docs/context/wmo-aanvraag/regels.md; B-056). `achternaam` en `huisnummer` blijven
// zoals ze waren, voor wie de naam en het adres alleen toont.

/** [F] B-030: de BRP kent man, vrouw en onbekend (element 04.10). */
export type BrpGeslacht = 'man' | 'vrouw' | 'onbekend';

/** Wat de BRP over een persoon geeft; synthetisch in de gesimuleerde adapter. */
export interface BrpPersoon {
  readonly voornamen: string;
  /** Voorvoegsel en geslachtsnaam, zoals je ze toont. */
  readonly achternaam: string;
  /** Het voorvoegsel van de geslachtsnaam (element 02.30), als de persoon er een heeft. */
  readonly voorvoegsel?: string | undefined;
  /** De geslachtsnaam zonder voorvoegsel (element 02.40). */
  readonly geslachtsnaam: string;
  readonly geslacht: BrpGeslacht;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string;
  /** Het huisnummer met de huisletter erachter, zoals je het toont. */
  readonly huisnummer: string;
  /** Het huisnummer als getal (element 11.20). */
  readonly huisnummerGetal: number;
  /** De huisletter (element 11.30), als het adres er een heeft. */
  readonly huisletter?: string | undefined;
  readonly postcode: string;
  readonly woonplaats: string;
}

export interface Brp {
  /** undefined als de BRP geen persoon met dit BSN kent. */
  bevraag(gemeente: GemeenteId, bsn: Bsn): Promise<BrpPersoon | undefined>;
}
