import { Ability } from '@serenity-js/core';

// Poorten van de DSL (ADR-0006, ADR-0016). De DSL kent geen HTTP, browser of database; de
// drivers in ../drivers implementeren deze abilities. Namen en ID's zijn die uit de
// specificatie ("Fatima", "M-1"); de drivers vertalen ze.

export interface Werkvoorraadregel {
  readonly melding: string;
  readonly termijnstatus: string | null;
  readonly uitleg: string;
}

export type UitkomstInzien = 'getoond' | 'geweigerd';

export type UitkomstOppakken = 'opgepakt' | 'geweigerd';

export type Teamrol = 'consulent' | 'teamleider';

/** Wat een consulent of teamleider op het platform doet, via de API of via de werkplek. */
export abstract class WerkMetHetPlatform extends Ability {
  abstract werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]>;
  /** De teamwerkvoorraad van een teamleider (ADR-0020). */
  abstract teamwerkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]>;
  abstract bekijkMelding(melding: string): Promise<UitkomstInzien>;
  abstract pakOp(melding: string): Promise<UitkomstOppakken>;
  /** De status zoals de consulent die ziet bij het inzien van de melding. */
  abstract statusVan(melding: string): Promise<string>;
}

export interface Auditregel {
  readonly melding: string;
  readonly handeling: string;
  readonly doel: string;
  readonly tijdstip: Date;
}

/** Testgegevens klaarzetten en de audittrail uitlezen, buiten de gebruikersinterface om. */
export abstract class BeheerTestgegevens extends Ability {
  abstract gemeentenBestaan(gemeenten: readonly string[]): Promise<void>;
  abstract consulentWerktVoor(consulent: string, gemeente: string): Promise<void>;
  abstract gemeenteVan(consulent: string): string;
  /** Een melding bij het standaardteam, toegewezen aan de consulent. */
  abstract wijsMeldingToe(gemeente: string, melding: string, meldingsdatum: string, consulent: string): Promise<void>;
  abstract auditregels(gemeente: string, consulent: string): Promise<readonly Auditregel[]>;
  /** Geeft een medewerker voor de duur van het scenario ook de rol consulent in het token. */
  abstract werktOokAlsConsulent(medewerker: string): Promise<void>;
  abstract teamBestaat(team: string, gemeente: string): Promise<void>;
  abstract wordtLid(medewerker: string, team: string, rol: Teamrol): Promise<void>;
  abstract verlaatTeam(medewerker: string, team: string): Promise<void>;
  /** Een melding bij een team, toegewezen aan een consulent of aan niemand (null). */
  abstract legMeldingBijTeam(
    melding: string,
    meldingsdatum: string,
    team: string,
    consulent: string | null,
  ): Promise<void>;
  /** De status zoals die in de database van de gemeente staat, buiten de gebruiker om. */
  abstract statusVan(gemeente: string, melding: string): Promise<string>;
  /** Herstelt wat een scenario buiten de database heeft veranderd, zoals een extra rol. */
  abstract ruimOp(): Promise<void>;
}
