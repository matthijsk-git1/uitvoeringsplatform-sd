import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Teamoverdrachtreden } from '../../herverdeling/domain/reden.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Adres, Gevonden, Zoekadres } from '../../wijk/domain/wijk.js';
import type { Afwezigheid } from '../domain/afwezigheid.js';
import type { Herverdeelreden } from '../domain/herverdelen.js';
import type { Status, Toonstatus } from '../domain/status.js';
import type { Teamrol } from '../domain/team.js';
import type { GeenConsulentReden, Verdeelregel } from '../domain/verdelen.js';

// Poort voor verdelen, herverdelen en overdragen (R-009, R-010; ADR-0027): alles in één transactie in de
// database van één gemeente, met een lock op het team, zodat twee wijzigingen in één team niet dezelfde
// telling of toewijzing gebruiken.

export interface TeVerdelenMelding {
  readonly id: string;
  readonly team: string;
  /** Is de wijk al eens opgezocht, met welke uitkomst ook (R-081)? */
  readonly wijkBepaald: boolean;
  readonly toegewezenAan: string | null;
  readonly status: Status;
}

export type NieuweToewijzing =
  | {
      readonly melding: string;
      readonly soort: 'verdeelregel';
      readonly consulent: string | null;
      readonly geenConsulentReden: GeenConsulentReden | null;
      readonly verdeelregel: { readonly id: string; readonly versie: number };
      /** ISO-tijdstip. */
      readonly tijdstip: string;
      readonly actor: string;
    }
  | {
      readonly melding: string;
      /** Door de teamleider (R-010). */
      readonly soort: 'herverdelen' | 'overdragen';
      readonly consulent: string;
      /** Null als de melding nog geen consulent had (AUD-067); de database toetst dat ook (migratie 0081). */
      readonly reden: Herverdeelreden | null;
      readonly toelichting: string | null;
      /** ISO-tijdstip. */
      readonly tijdstip: string;
      readonly actor: string;
    }
  | {
      readonly melding: string;
      /** Naar een ander team van de Wmo (R-010, AUD-017): de teamleider daar wijst haar toe. */
      readonly soort: 'ander team';
      readonly consulent: null;
      readonly vanTeam: string;
      readonly naarTeam: string;
      readonly reden: Teamoverdrachtreden;
      readonly toelichting: string | null;
      /** ISO-tijdstip. */
      readonly tijdstip: string;
      readonly actor: string;
    };

/**
 * Een seintje aan de nieuwe consulent; geen acceptatiestap (GC-044). Zonder eigenaar en status: de eigenaar is
 * wie de melding nu toegewezen heeft, de status volgt uit de afhandeling (ADR-0029, migratie 0018).
 */
export interface NieuweOverdrachttaak {
  readonly soort: 'overdracht';
  readonly melding: string;
}

export interface NieuwSignaal {
  readonly melding: string;
  readonly team: string;
  readonly reden: GeenConsulentReden;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export interface Verdeelopslag {
  /** Houdt andere verdelingen in dit team tegen tot het einde van de transactie. */
  vergrendelTeam(team: string): Promise<void>;
  haalMelding(id: string): Promise<TeVerdelenMelding | undefined>;
  /** Las de leverancier de tabel met adressen en wijken al eens in (R-081)? */
  heeftWijktabel(): Promise<boolean>;
  /** Het adres van de cliënt bij de melding; null als er geen cliënt bekend is. */
  adresVanCliënt(melding: string): Promise<Adres | null>;
  wijkBij(adres: Zoekadres): Promise<Gevonden>;
  /** Welk team op deze dag de meldingen uit de wijk krijgt (R-082), en het nummer van die vastlegging; undefined als dat er geen is. */
  wijkteamOp(wijkcode: string, dag: Kalenderdatum): Promise<{ readonly id: number; readonly team: string } | undefined>;
  /** `wijkteam`: het nummer van de vastlegging die het team koos, of null. */
  legWijkVast(melding: string, wijk: Gevonden, wijkteam: number | null): Promise<void>;
  /** Staat er al een regel in de geschiedenis van toewijzingen, ook een zonder consulent? */
  isVerdeeld(melding: string): Promise<boolean>;
  /** De verdeelregel die op deze dag voor het team geldt (R-076), of undefined als het team dan niet automatisch verdeelt. */
  verdeelregelVan(team: string, dag: Kalenderdatum): Promise<Verdeelregel | undefined>;
  /** De medewerkers met de rol consulent in het team. */
  consulentenIn(team: string): Promise<string[]>;
  afwezighedenVan(medewerkers: readonly string[]): Promise<Afwezigheid[]>;
  /** Wie van deze medewerkers nog nooit inlogde (AUD-018). */
  nooitIngelogdVan(medewerkers: readonly string[]): Promise<string[]>;
  /** De meldingen in het team, behalve deze. */
  andereMeldingenIn(
    team: string,
    behalve: string,
  ): Promise<{ readonly toegewezenAan: string | null; readonly status: Toonstatus }[]>;
  /** Tijdstip (ISO) van de laatste toewijzing per consulent; null als die er nooit een kreeg. */
  laatsteToewijzingen(consulenten: readonly string[]): Promise<Map<string, string | null>>;
  wijsToe(melding: string, consulent: string): Promise<void>;
  /** Alleen als de melding nog aan `van` is toegewezen; false als iemand anders hem net wijzigde. */
  herverdeel(melding: string, van: string | null, naar: string): Promise<boolean>;
  /** Een team van de Wmo, en of het een teamleider heeft; undefined als het er niet is of van een ander domein is. */
  wmoTeam(id: string): Promise<{ readonly id: string; readonly heeftTeamleider: boolean } | undefined>;
  /** Naar een ander team, zonder consulent. Alleen als het team en de consulent nog zijn zoals `van`; anders false. */
  naarTeam(
    melding: string,
    van: { readonly team: string; readonly consulent: string | null },
    naar: string,
  ): Promise<boolean>;
  /** De rollen van een medewerker in een team (ADR-0020). */
  teamrollenVan(team: string, medewerker: string): Promise<Teamrol[]>;
  /** De meldingen in het team die aan deze consulent zijn toegewezen. */
  meldingenVan(
    team: string,
    consulent: string,
  ): Promise<
    {
      readonly id: string;
      readonly zaaknummer: string;
      readonly status: Status;
      readonly gesloten?: boolean;
      readonly openTaak?: boolean;
    }[]
  >;
  voegToewijzingToe(toewijzing: NieuweToewijzing): Promise<void>;
  voegSignaalToe(signaal: NieuwSignaal): Promise<void>;
  voegTaakToe(taak: NieuweOverdrachttaak): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Verdeeltransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verdeelopslag) => Promise<T>): Promise<T>;
}
