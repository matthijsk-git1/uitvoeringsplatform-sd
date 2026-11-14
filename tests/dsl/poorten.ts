import { Ability } from '@serenity-js/core';

// Poorten van de DSL (ADR-0006, ADR-0016). De DSL kent geen HTTP, browser of database; de
// drivers in ../drivers implementeren deze abilities. Namen en ID's zijn die uit de
// specificatie ("Fatima", "M-1"); de drivers vertalen ze.

export interface Werkvoorraadregel {
  readonly melding: string;
  readonly termijnstatus: string | null;
  readonly uitleg: string;
  /** De uiterste datum van het onderzoek (JJJJ-MM-DD), of null als die niet te bepalen is (R-001). */
  readonly einddatum: string | null;
}

export type UitkomstInzien = 'getoond' | 'geweigerd';

export type UitkomstOppakken = 'opgepakt' | 'geweigerd';

/** Het verstrekken van het verslag (R-014): gelukt met het ID en het tijdstip (ISO), of geweigerd met de reden. */
export type UitkomstVerstrekken =
  | { readonly verslag: string; readonly verstrektOp: string }
  | { readonly geweigerd: 'leeg onderwerp'; readonly leeg: readonly string[] }
  | { readonly geweigerd: 'geen instemming' | 'geen toegang' };

export type UitkomstAfhandelen = 'afgehandeld' | 'geweigerd';

export type UitkomstHerverdelen = 'herverdeeld' | 'geweigerd';

/** Een taak bij een melding (ADR-0029), zoals de consulent hem ziet. */
export interface Taak {
  readonly soort: string;
  readonly correctieverzoek: string | null;
  readonly status: 'open' | 'afgehandeld';
  /** Is de consulent die kijkt de eigenaar? */
  readonly vanMij: boolean;
}

/** Het verslag zoals de cliënt het in het portaal leest (R-014). */
export interface VerslagVoorDeInwoner {
  readonly versie: number;
  /** ISO-tijdstip, of alleen de dag (JJJJ-MM-DD) als het portaal alleen de dag toont; de DSL vergelijkt de dag. */
  readonly verstrektOp: string;
  /** De letters van de onderwerpen die ingevuld zijn, of niet van toepassing met een reden. */
  readonly ingevuld: readonly string[];
}

/** Hoe een correctieverzoek is afgehandeld (R-017). */
export interface Correctie {
  readonly status: 'open' | 'verwerkt' | 'niet overgenomen';
  readonly uitleg: string | null;
}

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
  /** Het concept van het verslag met deze onderwerpen ingevuld (R-012); de andere blijven leeg. */
  abstract vulVerslagIn(melding: string, letters: readonly string[]): Promise<void>;
  abstract verstrekVerslag(melding: string): Promise<UitkomstVerstrekken>;
  /** Verwerkt het verzoek: een nieuwe versie waarin één onderwerp is aangepast (R-017). */
  abstract verwerkCorrectie(melding: string, correctie: string): Promise<UitkomstAfhandelen>;
  abstract neemCorrectieNietOver(melding: string, correctie: string, uitleg: string): Promise<UitkomstAfhandelen>;
  abstract takenBij(melding: string): Promise<readonly Taak[]>;
  /** Een melding bij een andere consulent leggen, met een reden en zo nodig een toelichting (R-010). */
  abstract herverdeel(
    melding: string,
    naar: string,
    reden: string | null,
    toelichting: string | null,
  ): Promise<UitkomstHerverdelen>;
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
  /** De laatste verstrekte versie, of geweigerd: niet de cliënt, of er is niets verstrekt (R-014). */
  abstract leesVerslag(melding: string): Promise<VerslagVoorDeInwoner | 'geweigerd'>;
  /** Vraagt om een correctie; geeft het ID van het verzoek (R-017). */
  abstract vraagCorrectie(melding: string, tekst: string): Promise<string>;
  abstract correctie(melding: string, correctie: string): Promise<Correctie>;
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
  /** Of de melding aan deze consulent is toegewezen, in de database van diens gemeente. */
  abstract isToegewezenAan(melding: string, consulent: string): Promise<boolean>;
  /** Wijst een melding die een inwoner in het portaal deed, toe aan een consulent van dezelfde gemeente. */
  abstract wijsGemeldeMeldingToe(melding: string, consulent: string): Promise<void>;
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
