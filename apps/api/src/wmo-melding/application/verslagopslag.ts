import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Onderwerp } from '../domain/verslag.js';
import type { MeldingGegevens } from './poorten.js';

// Poort voor het verslag (R-011 t/m R-014; ADR-0028): alles in één transactie in de database van één
// gemeente. Het concept mag de consulent bijwerken; verstrekte versies (bouwstap D1b) alleen toevoegen.

export interface OpgeslagenConcept {
  readonly verslag: string;
  /** ISO-tijdstip. */
  readonly bijgewerkt: string;
  readonly bijgewerktDoor: string;
  /** Alleen de onderwerpen die in het concept staan; de use case vult aan tot zeven. */
  readonly onderwerpen: readonly Onderwerp[];
}

export interface Verslagopslag {
  haalMelding(id: string): Promise<MeldingGegevens | undefined>;
  /** Het ID van het verslag bij deze melding, of undefined als er nog geen is. */
  verslagVan(melding: string): Promise<string | undefined>;
  /** Maakt de kop aan als die er nog niet is; geeft het ID van het verslag bij de melding. */
  maakVerslag(nieuwId: string, melding: string): Promise<string>;
  concept(verslag: string): Promise<OpgeslagenConcept | undefined>;
  /** Vervangt het concept: precies de zeven onderwerpen. */
  bewaarConcept(verslag: string, bijgewerkt: string, door: string, onderwerpen: readonly Onderwerp[]): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Verslagtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T>;
}
