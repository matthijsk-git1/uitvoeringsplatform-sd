import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { OpgeslagenTaak } from '../domain/taak.js';
import type { MeldingGegevens } from './poorten.js';

// De poort voor het afhandelen van een taak (ADR-0029, aanvulling 2026-12-05): alles in één transactie in de database
// van één gemeente, en eerst de lock op de melding (ADR-0033, LES-0015).

export interface Taakopslag {
  /** Neemt de rij-lock op de melding en geeft haar terug; undefined als ze niet bestaat. */
  vergrendelMelding(id: string): Promise<MeldingGegevens | undefined>;
  /** De taak met dit ID bij deze melding, of undefined; met of een nieuwere overdracht haar liet vervallen (R-010, AUD-067). */
  taak(melding: string, taak: string): Promise<(OpgeslagenTaak & { readonly vervallen: boolean }) | undefined>;
  /** Voegt de afhandeling toe; alleen toevoegen, nooit bijwerken (ADR-0029). */
  handelAf(taak: string, door: string, tijdstip: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Taaktransacties {
  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Taakopslag) => Promise<T>): Promise<T>;
}
