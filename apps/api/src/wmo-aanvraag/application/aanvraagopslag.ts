import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Meldingpoort } from '../../wmo-melding/application/meldingpoort.js';
import type { Kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import type { Voorziening, Weg } from '../domain/aanvraag.js';

// Poort voor de aanvraag (R-025; ADR-0037, optie 1A en 2A): alles in één transactie in de database van één gemeente.
// De melding, de cliënt, de instemming en het bericht komen van wmo-melding (`Meldingpoort`); de aanvraag zelf en de
// lijst met voorzieningen zijn van deze context. Alleen toevoegen. Wie schrijft, neemt eerst de lock op de melding
// (ADR-0033).

/** Een aanvraag zoals ze is opgeslagen; ze verandert daarna nooit (R-025). */
export interface OpgeslagenAanvraag {
  readonly id: string;
  readonly melding: string;
  readonly voorziening: Voorziening;
  readonly aanvraagdatum: Kalenderdatum;
  readonly weg: Weg;
  /** ISO-tijdstip van bevestigen in het portaal; null bij registreren. */
  readonly ontvangenOp: string | null;
  /** ISO-tijdstip en het interne ID van de consulent; null bij een aanvraag uit het portaal. */
  readonly geregistreerdOp: string | null;
  readonly geregistreerdDoor: string | null;
}

export interface Aanvraagopslag extends Meldingpoort {
  /** De voorziening uit de lijst van de gemeente, of undefined als ze er niet in staat (PL3). */
  voorziening(id: string): Promise<Voorziening | undefined>;
  /** De aanvraag bij deze melding, of undefined: er is er hoogstens één (PL2). */
  aanvraagBij(melding: string): Promise<OpgeslagenAanvraag | undefined>;
  voegAanvraagToe(aanvraag: OpgeslagenAanvraag): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Aanvraagtransacties {
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Aanvraagopslag) => Promise<T>): Promise<T>;
}
