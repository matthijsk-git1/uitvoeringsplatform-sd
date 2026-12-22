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
  /** De voornamen, om een kind aan te duiden voor de eigen ouder (R-037 van jeugd); null als ze onbekend zijn. */
  voornamenVan(persoon: string): Promise<string | null>;
  /** Wie dit is, voor een medewerker die zijn zaak behandelt (R-041 van jeugd); null als de persoon er niet is. Geen BSN. */
  wieIs(persoon: string): Promise<PersoonInHetKort | null>;
}

/** Naam en geboortedatum van een persoon, zonder BSN en adres. */
export interface PersoonInHetKort {
  readonly voornamen: string | null;
  readonly achternaam: string | null;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string | null;
}

/**
 * Poort om een persoon te verwijderen bij het vernietigen van zijn laatste zaak (R-036 van de context archief;
 * ADR-0041). Alleen het beheercommando dat vernietigt gebruikt haar, met de rol `vernietiger_<gemeente>`; de app-rol
 * mag een persoon niet verwijderen. Wie aanroept, heeft al vastgesteld dat niets meer naar de persoon verwijst.
 */
export interface Personenverwijderaar {
  /** Verwijdert de persoon. Geeft de ID's van de herkomsten waar hij naar verwees. */
  verwijder(persoon: string): Promise<string[]>;
  /** Verwijdert een herkomst als geen persoon er meer naar verwijst; ze noemt alleen een soort en een tijdstip. */
  verwijderHerkomstZonderPersoon(herkomst: string): Promise<void>;
}

/** Een ander maakte tegelijk een persoon met hetzelfde BSN aan (RG2); de transactie is teruggedraaid. */
export class BsnBestaatAl extends Error {
  constructor() {
    super('Er bestaat al een persoon met dit BSN');
    this.name = 'BsnBestaatAl';
  }
}
