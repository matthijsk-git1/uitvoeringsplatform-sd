import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { TeVergelijken } from '../../personen/domain/vergelijken.js';
import type { RedenGeenDubbele } from '../domain/dubbele-persoon.js';
import type { OpgeslagenTaak } from '../domain/taak.js';
import type { MeldingGegevens } from './poorten.js';

// De poort voor het afhandelen van een taak (ADR-0029, aanvulling 2026-12-05): alles in één transactie in de database
// van één gemeente, en eerst de lock op de melding (ADR-0033, LES-0015).

/** De twee personen bij een taak `mogelijke dubbele persoon` (R-006): die van de melding en die op wie ze lijkt. Nooit loggen of doorgeven. */
export interface Dubbele {
  readonly persoon: TeVergelijken;
  readonly kandidaat: TeVergelijken & { readonly id: string };
  readonly afgehandeld: boolean;
}

export interface Taakopslag {
  /** Neemt de rij-lock op de melding en geeft haar terug; undefined als ze niet bestaat. */
  vergrendelMelding(id: string): Promise<MeldingGegevens | undefined>;
  /** De taak met dit ID bij deze melding, of undefined; met of een nieuwere overdracht haar liet vervallen (R-010, AUD-067). */
  taak(melding: string, taak: string): Promise<(OpgeslagenTaak & { readonly vervallen: boolean }) | undefined>;
  /** De taak `mogelijke dubbele persoon` met dit ID bij deze melding, of undefined; ook bij een andere soort (R-006, AUD-076). */
  dubbele(melding: string, taak: string): Promise<Dubbele | undefined>;
  /** Voegt de afhandeling toe; alleen toevoegen, nooit bijwerken (ADR-0029). De reden alleen bij een mogelijke dubbele persoon. */
  handelAf(taak: string, door: string, tijdstip: string, reden?: RedenGeenDubbele): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Taaktransacties {
  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Taakopslag) => Promise<T>): Promise<T>;
}
