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

/** Wat de ontvangstbevestiging noemt (R-008); datums als JJJJ-MM-DD. */
export interface Ontvangstbevestiging {
  readonly melding: string;
  readonly meldingsdatum: string;
  readonly onderzoekUiterlijk: string;
  readonly planInElkGevalTotEnMet: string;
  readonly cliëntondersteuning: string;
}

export interface EigenZaak {
  readonly melding: string;
  readonly status: string;
  readonly onderzoekUiterlijk: string;
}

export type UitkomstMelden = Ontvangstbevestiging | 'geweigerd';

/** Wat een inwoner in het portaal doet (ADR-0026), via de API of via het portaal in de browser. */
export abstract class GebruikHetPortaal extends Ability {
  /** Melden voor zichzelf, met of zonder instemming met berichten via het portaal (Awb art. 2:8). */
  abstract meld(instemmingPortaal: boolean): Promise<UitkomstMelden>;
  abstract eigenZaken(): Promise<readonly EigenZaak[]>;
  abstract bekijkEigenMelding(melding: string): Promise<UitkomstInzien>;
  /** Of de ontvangstbevestiging van deze melding bij de berichten staat (R-021). */
  abstract staatBevestigingBijDeBerichten(melding: string): Promise<boolean>;
}

/** Wie een handeling in de audittrail deed, gezien vanuit de melding. */
export type Door = 'de cliënt' | 'het systeem' | 'een ander';

export interface AuditregelOverMelding {
  readonly handeling: string;
  readonly doel: string;
  readonly door: Door;
  readonly tijdstip: Date;
}

export type Verdeling = 'wijk' | 'caseload';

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
  /** Elke auditregel over een melding in de audittrail van een gemeente, ongeacht wie hem schreef. */
  abstract auditOverMelding(gemeente: string, melding: string): Promise<readonly AuditregelOverMelding[]>;
  abstract isToegewezen(gemeente: string, melding: string): Promise<boolean>;
  /**
   * Meldingen uit het portaal (het standaardteam, ADR-0020) krijgen voor de duur van het scenario een verdeelregel
   * met een versie boven de hoogste die er al is (ADR-0027).
   */
  abstract verdeelPortaalmeldingen(gemeente: string, soort: Verdeling): Promise<void>;
  /** Voor de duur van het scenario lid van het team dat de meldingen uit het portaal krijgt. */
  abstract wordtLidVanHetPortaalteam(medewerker: string, rol: Teamrol): Promise<void>;
  /**
   * De consulent is lid van het portaalteam en heeft daar de minste openstaande meldingen (C-R02): een
   * synthetische collega krijgt er één meer, wat eerdere runs ook achterlieten.
   */
  abstract heeftDeMinsteInHetPortaalteam(consulent: string): Promise<void>;
  /** Herstelt wat een scenario heeft veranderd: een extra rol, en een verdeelregel of lidmaatschap van het portaalteam. */
  abstract ruimOp(): Promise<void>;
}
