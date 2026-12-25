import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { SoortTeamwijziging } from '../domain/beheer.js';

/** Wie beheert: het interne ID uit het token, de gemeente uit de issuer en de rollen (ADR-0014). */
export interface Beheerder {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
}

export interface TeamRij {
  readonly id: string;
  readonly naam: string;
  /** Het domein van het team; verandert nooit (ADR-0042). */
  readonly domein: Domein;
  /** Of dit het team is dat de nieuwe zaken van zijn domein krijgt (AUD-017). */
  readonly ontvangtNieuweZaken: boolean;
}

export interface LidRij {
  readonly team: string;
  readonly medewerker: string;
  readonly rol: RolInTeam;
  /** De weergavenaam, of null als de medewerker geen rij in `medewerker` heeft (ADR-0034). */
  readonly naam: string | null;
  /** Of de medewerker ooit inlogde (AUD-018). */
  readonly ingelogd: boolean;
}

export interface MedewerkerRij {
  readonly id: string;
  readonly naam: string;
  /** Of de medewerker ooit inlogde (AUD-018). */
  readonly ingelogd: boolean;
}

/** Een medewerker bij een wijziging: het ID, en de naam van nu of null als die er niet is. */
export interface Wie {
  readonly id: string;
  readonly naam: string | null;
}

/** Eén wijziging van een team (R-023, AUD-075). Wat niet bij de soort hoort, is null. */
export interface Teamwijziging {
  readonly tijdstip: Date;
  readonly soort: SoortTeamwijziging;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde, met de beheerrol van de database. */
  readonly door: Wie | null;
  /** De naam die het team kreeg, en de naam ervoor. */
  readonly naam: string | null;
  readonly naamOud: string | null;
  /** Van wie het lidmaatschap is, en met welke rol. */
  readonly lid: Wie | null;
  readonly rol: RolInTeam | null;
}

/**
 * De opslag van het beheer binnen één transactie in de database van één gemeente, als `teambeheer_<gemeente>`
 * (migratie 0027). Elke wijziging laat via de trigger van migratie 0026 een rij in de geschiedenis en een auditregel
 * na, met de beheerder als actor; de weigeringen en het raadplegen schrijft de use case met `schrijfAudit`.
 */
export interface Beheeropslag {
  /** Dezelfde lock op het team als bij verdelen, herverdelen en overdragen (ADR-0033, BE-T3). */
  vergrendelTeam(team: string): Promise<void>;
  /** Een lock op het ID van een medewerker: twee keer tegelijk toevoegen geeft zo geen 500 (LES-0015). */
  vergrendelMedewerker(medewerker: string): Promise<void>;
  teams(): Promise<TeamRij[]>;
  team(id: string): Promise<TeamRij | undefined>;
  leden(teams: readonly string[]): Promise<LidRij[]>;
  /** De nieuwste wijzigingen van dit team, de laatste eerst, hoogstens `hoogstens` (migratie 0077). */
  wijzigingen(team: string, hoogstens: number): Promise<Teamwijziging[]>;
  medewerkers(): Promise<MedewerkerRij[]>;
  medewerker(id: string): Promise<MedewerkerRij | undefined>;
  /**
   * Hoeveel zaken in het team nog werk zijn van deze medewerker, in elk domein (BH8; ADR-0042, optie 4A). Bij de Wmo: de
   * meldingen met een status anders dan `afgerond` of met een open taak (ADR-0038, optie 6A).
   */
  openWerk(team: string, medewerker: string): Promise<number>;
  /** Het team dat de nieuwe zaken van dit domein krijgt, of null als het domein uit staat (AUD-017). */
  ontvangendTeam(domein: Domein): Promise<string | null>;
  /**
   * Kiest het team dat voortaan de nieuwe zaken van dit domein krijgt. De trigger van migratie 0065 legt de wijziging vast, met het doel
   * `inrichting beheren`; is het dit team al, dan verandert er niets en komt er niets bij.
   */
  kiesOntvangendTeam(domein: Domein, team: string): Promise<void>;
  maakTeam(team: Omit<TeamRij, 'ontvangtNieuweZaken'>): Promise<void>;
  hernoemTeam(team: Pick<TeamRij, 'id' | 'naam'>): Promise<void>;
  voegLidToe(team: string, medewerker: string, rol: RolInTeam): Promise<void>;
  beeindigLid(team: string, medewerker: string, rol: RolInTeam): Promise<void>;
  voegMedewerkerToe(medewerker: Pick<MedewerkerRij, 'id' | 'naam'>): Promise<void>;
  wijzigNaam(medewerker: Pick<MedewerkerRij, 'id' | 'naam'>): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Beheertransacties {
  /**
   * Eén transactie met de beheerder als actor van de trigger (`uitvoeringsplatform.actor` en `uitvoeringsplatform.doel`
   * met `set_config(..., true)`). Een lock die te lang wacht, wordt `MeldingBezet` (ADR-0033).
   */
  binnen<T>(gemeente: GemeenteId, actor: string, werk: (opslag: Beheeropslag) => Promise<T>): Promise<T>;
}
