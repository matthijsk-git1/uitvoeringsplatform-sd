import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Status } from '../domain/status.js';
import type { Afwezigheid, GeenConsulentReden, Verdeelregel } from '../domain/verdelen.js';

// Poort voor verdelen (R-009; ADR-0027): alles in één transactie in de database van één gemeente, met
// een lock op het team, zodat twee toewijzingen in één team niet dezelfde telling gebruiken.

export interface TeVerdelenMelding {
  readonly id: string;
  readonly team: string;
  readonly wijkcode: string | null;
  readonly toegewezenAan: string | null;
}

export type NieuweToewijzing = {
  readonly melding: string;
  readonly soort: 'verdeelregel';
  readonly consulent: string | null;
  readonly geenConsulentReden: GeenConsulentReden | null;
  readonly verdeelregel: { readonly id: string; readonly versie: number };
  /** ISO-tijdstip. */
  readonly tijdstip: string;
  readonly actor: string;
};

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
  /** De hoogste versie van de verdeelregel van het team, of undefined als het team er geen heeft. */
  verdeelregelVan(team: string): Promise<Verdeelregel | undefined>;
  /** De medewerkers met de rol consulent in het team. */
  consulentenIn(team: string): Promise<string[]>;
  afwezighedenVan(medewerkers: readonly string[]): Promise<Afwezigheid[]>;
  /** De meldingen in het team, behalve deze. */
  andereMeldingenIn(
    team: string,
    behalve: string,
  ): Promise<{ readonly toegewezenAan: string | null; readonly status: Status }[]>;
  /** Tijdstip (ISO) van de laatste toewijzing per consulent; null als die er nooit een kreeg. */
  laatsteToewijzingen(consulenten: readonly string[]): Promise<Map<string, string | null>>;
  wijsToe(melding: string, consulent: string): Promise<void>;
  voegToewijzingToe(toewijzing: NieuweToewijzing): Promise<void>;
  voegSignaalToe(signaal: NieuwSignaal): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Verdeeltransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verdeelopslag) => Promise<T>): Promise<T>;
}
