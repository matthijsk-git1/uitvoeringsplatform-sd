import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';

// ADR-0033, aanvulling 2026-11-14: een lock_timeout van 5 seconden. Wacht een statement langer op een lock
// (op de melding of op het team), dan vertaalt de opslag SQLSTATE `55P03` naar `MeldingBezet`. De API geeft dan
// 503 met `Retry-After`. Niet 409: er is niets fout aan het verzoek; het kan zo opnieuw. Geen automatische
// nieuwe poging: die houdt de pool juist langer vast.

/** Een andere transactie houdt de melding of het team te lang vast; de transactie is teruggedraaid. */
export class MeldingBezet extends Error {
  constructor() {
    super('De melding is even bezet');
    this.name = 'MeldingBezet';
  }
}

/** Een opslag die in een transactie een auditregel kan schrijven. */
interface MetAudit {
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/** Elke poort met `binnen` en een opslag met `schrijfAudit`. */
export interface AuditTransacties {
  binnen(gemeente: GemeenteId, werk: (opslag: MetAudit) => Promise<void>): Promise<void>;
}

/** Schrijft één auditregel in een nieuwe transactie, los van de transactie die op de lock stuitte. */
export const auditInNieuweTransactie =
  (transacties: AuditTransacties, gemeente: GemeenteId, regel: AuditRegel) => (): Promise<void> =>
    transacties.binnen(gemeente, (opslag) => opslag.schrijfAudit(regel));

/**
 * Voert het werk uit. Geeft het `MeldingBezet`, dan eerst de auditregel `<handeling> bezet` (ADR-0020: elke
 * weigering op een melding met een auditregel), daarna de fout door. De auditregel neemt geen lock, dus wacht
 * niet op wie de lock vasthoudt. Lukt ook die niet, dan gaat die fout door (500), zoals bij elke databasefout.
 */
export async function metAuditBijBezet<T>(werk: () => Promise<T>, schrijfAudit: () => Promise<void>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    if (fout instanceof MeldingBezet) await schrijfAudit();
    throw fout;
  }
}
