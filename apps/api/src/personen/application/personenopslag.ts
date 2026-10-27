import type { BestaandePersoon, Bsn } from '../domain/koppelen.js';

// Poort naar de personen in de database van één gemeente (ADR-0025, aanvulling 2026-10-27). De tabellen
// `persoon` en `herkomst` zijn van deze module; andere modules lezen en schrijven ze alleen via deze poort
// (ADR-0001). De adapter werkt binnen de transactie van wie hem gebruikt, zodat koppelen en melden samen
// slagen of samen falen (R-006, R-007). Alleen toevoegen: een bestaande persoon wordt nooit bijgewerkt of
// samengevoegd (ADR-0024 P4).

export type Herkomstsoort = 'digid' | 'brp' | 'invoer';

export interface NieuwePersoon {
  readonly id: string;
  readonly bsn: Bsn | null;
  readonly bsnHerkomst: string | null;
  readonly voornamen: string;
  readonly achternaam: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly straat: string | null;
  readonly huisnummer: string;
  readonly postcode: string;
  readonly woonplaats: string | null;
  readonly gegevensHerkomst: string;
}

export interface Personenopslag {
  metBsn(bsn: Bsn): Promise<BestaandePersoon[]>;
  metAchternaamEnGeboortedatum(achternaam: string, geboortedatum: string): Promise<BestaandePersoon[]>;
  voegHerkomstToe(id: string, soort: Herkomstsoort): Promise<void>;
  voegToe(persoon: NieuwePersoon): Promise<void>;
  /** Het BSN van een persoon, of null (een persoon zonder BSN). */
  bsnVan(persoon: string): Promise<Bsn | null>;
}

/** Een ander maakte tegelijk een persoon met hetzelfde BSN aan (RG2); de transactie is teruggedraaid. */
export class BsnBestaatAl extends Error {
  constructor() {
    super('Er bestaat al een persoon met dit BSN');
    this.name = 'BsnBestaatAl';
  }
}
