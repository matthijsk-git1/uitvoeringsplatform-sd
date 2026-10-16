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

/** Wat een consulent op het platform doet. Nu via de API; later ook via de werkplek. */
export abstract class WerkMetHetPlatform extends Ability {
  abstract werkvoorraad(peildatum: string | undefined): Promise<readonly Werkvoorraadregel[]>;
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
  abstract wijsMeldingToe(gemeente: string, melding: string, meldingsdatum: string, consulent: string): Promise<void>;
  abstract auditregels(gemeente: string, consulent: string): Promise<readonly Auditregel[]>;
}
