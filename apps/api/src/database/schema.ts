import type { ColumnType, Generated } from 'kysely';

/** Databaseschema van een gemeentedatabase, met de hand bijgehouden (ADR-0011). */
export interface Schema {
  melding: MeldingTabel;
  audit: AuditTabel;
  team: TeamTabel;
  teamlid: TeamlidTabel;
  herkomst: HerkomstTabel;
  persoon: PersoonTabel;
  betrokkenheid: BetrokkenheidTabel;
  taak: TaakTabel;
  verslag: VerslagTabel;
}

export interface MeldingTabel {
  id: string;
  /** Kalenderdatum JJJJ-MM-DD, zonder tijdzone (zie pg-typeparser in gemeente-databases.ts). */
  meldingsdatum: string;
  /**
   * Het exacte ontvangsttijdstip (R-001); null bij meldingen van vóór migratie 0007. De app-rol mag
   * het niet wijzigen, net als de meldingsdatum.
   */
  ontvangen_op: ColumnType<Date | null, string | null | undefined, never>;
  /** Intern ID van de consulent, geen naam. */
  toegewezen_aan: string | null;
  /** nieuw | in behandeling | afgerond (R-004); standaard nieuw, met een check in de database. */
  status: ColumnType<string, string | undefined, string>;
  /** Het team waar de melding ligt; verplicht (ADR-0020). */
  team: string;
  /** Synthetische vrije tekst; kan gezondheidsgegevens bevatten (V13). Nooit loggen. */
  hulpvraag: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Waar een persoonsgegeven vandaan komt (ADR-0024 P2); zonder kopie van het BSN. */
export interface HerkomstTabel {
  id: Generated<string>;
  /** digid | brp | invoer, met een check in de database. */
  soort: string;
  tijdstip: Generated<Date>;
}

/** Eén persoon per gemeentedatabase (ADR-0024 P1); de app-rol mag lezen en toevoegen, niet wijzigen. */
export interface PersoonTabel {
  id: Generated<string>;
  /** Alleen hier; nooit in een URL, log of auditregel (P4). Uniek per gemeente. */
  bsn: string | null;
  bsn_herkomst: string | null;
  voornamen: string | null;
  achternaam: string | null;
  /** Kalenderdatum JJJJ-MM-DD. */
  geboortedatum: string | null;
  straat: string | null;
  huisnummer: string | null;
  postcode: string | null;
  woonplaats: string | null;
  gegevens_herkomst: string;
}

/** De rol van een persoon in één melding (ADR-0024 P1, P3). */
export interface BetrokkenheidTabel {
  melding: string;
  persoon: string;
  /** cliënt | melder namens, met een check in de database. */
  rol: string;
  /** Waarop de koppeling rust (R-006). */
  koppelgrond: string;
  koppelherkomst: string;
}

/** Werk voor een medewerker, zoals een mogelijke dubbele persoon (R-006). */
export interface TaakTabel {
  id: Generated<string>;
  soort: string;
  melding: string;
  persoon: string;
  kandidaat: string;
  aangemaakt: Generated<Date>;
}

/** Minimaal verslag van het onderzoek; alleen-lezen voor de app-rol tot stap 5. */
export interface VerslagTabel {
  id: string;
  melding: string;
  tekst: string;
}

/** Alleen-lezen voor de app-rol (ADR-0020). */
export interface TeamTabel {
  id: string;
  naam: string;
}

/** Lidmaatschap met een rol in het team; alleen-lezen voor de app-rol (ADR-0020). */
export interface TeamlidTabel {
  team: string;
  /** Intern ID van de medewerker (sub uit het token), geen naam. */
  medewerker: string;
  /** consulent | teamleider, met een check in de database. */
  rol: string;
}

/** Append-only; de app-rol heeft alleen SELECT en INSERT (ADR-0012). */
export interface AuditTabel {
  /** bigserial; pg levert bigint als string. */
  id: Generated<string>;
  tijdstip: Generated<Date>;
  gemeente: string;
  actor: string;
  /** medewerker | persoon | systeem | beheer (ADR-0025); zonder waarde beheer, voor de beheerscripts. */
  actortype: ColumnType<string, string | undefined, never>;
  handeling: string;
  objecttype: string;
  object_id: string;
  doel: string;
}
