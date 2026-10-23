import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Reactie } from '../domain/reactie.js';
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

/** Een verstrekte versie, zonder de onderwerpen. */
export interface Versie {
  readonly versie: number;
  /** ISO-tijdstip waarop de versie in het portaal toegankelijk werd (B-007 art. 2:19 onder b). */
  readonly verstrektOp: string;
  /** De persoon aan wie is verstrekt: de cliënt. */
  readonly verstrektAan: string;
}

/** De laatste reactie van de cliënt op een versie (R-015), met het tijdstip (ISO). */
export interface GegevenReactie extends Reactie {
  readonly tijdstip: string;
}

export interface VerstrekteVersie extends Versie {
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
  /** De verstrekte versies, oplopend. */
  versies(verslag: string): Promise<Versie[]>;
  /** De persoon met de rol cliënt bij de melding. */
  cliëntVan(melding: string): Promise<string | undefined>;
  /** Heeft de persoon ingestemd met berichten via het portaal (B-007 art. 2:8)? */
  heeftInstemming(persoon: string): Promise<boolean>;
  /** De laatste reactie op deze versie, of undefined. */
  laatsteReactie(verslag: string, versie: number): Promise<GegevenReactie | undefined>;
  voegReactieToe(verslag: string, versie: number, persoon: string, reactie: GegevenReactie): Promise<void>;
  /** Een momentopname: de versie en haar zeven onderwerpen; daarna verandert ze nooit meer. */
  voegVersieToe(verslag: string, versie: Versie, door: string, onderwerpen: readonly Onderwerp[]): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/** Voor het portaal: het verslag bij een melding en de laatste verstrekte versie, buiten een transactie. */
export interface PortaalVerslagLezer {
  laatsteVersie(
    gemeente: GemeenteId,
    melding: string,
  ): Promise<{ readonly verslag: string; readonly versie: VerstrekteVersie | undefined } | undefined>;
  laatsteReactieOp(gemeente: GemeenteId, verslag: string, versie: number): Promise<GegevenReactie | undefined>;
}

export interface Verslagtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T>;
}
