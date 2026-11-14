import { MeldingBezet } from '../../application/melding-bezet.js';

// ADR-0033, aanvulling 2026-11-14: de enige plek die SQLSTATE `55P03` (lock_not_available) vertaalt. Elke
// transactiewrapper van een opslag met een lock gebruikt deze functie.

/** Wachtte een statement langer dan `lock_timeout` op een lock? */
export function isLockTimeout(fout: unknown): boolean {
  return typeof fout === 'object' && fout !== null && (fout as { code?: unknown }).code === '55P03';
}

/**
 * Voert het werk uit; een `55P03` wordt `MeldingBezet`. Bewust zonder `cause`: de fout van pg kan een waarde uit
 * een query noemen. Postgres heeft de transactie al afgebroken, dus er is niets geschreven.
 */
export async function vertaalLockTimeout<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    // eslint-disable-next-line preserve-caught-error -- de oorzaak kan een waarde uit een query bevatten
    if (isLockTimeout(fout)) throw new MeldingBezet();
    throw fout;
  }
}
