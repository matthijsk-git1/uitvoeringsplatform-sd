import { MeldingBezet } from './melding-bezet.js';

// ADR-0033, aanvulling 2026-11-14: de enige plek die SQLSTATE `55P03` (lock_not_available) vertaalt. Elke
// transactiewrapper van een opslag met een lock gebruikt deze functie.

const heeftCode = (fout: unknown, code: string): boolean =>
  typeof fout === 'object' && fout !== null && (fout as { code?: unknown }).code === code;

/** Wachtte een statement langer dan `lock_timeout` op een lock? */
export const isLockTimeout = (fout: unknown): boolean => heeftCode(fout, '55P03');

/**
 * Stopte postgres een query (`query_canceled`)? Bij de API komt dat door `statement_timeout` (ADR-0033, aanvulling 2026-12-25; AUD-049). Een
 * beheerder die een query met de hand stopt, geeft dezelfde code; ook dan kan het verzoek opnieuw.
 */
export const isQueryTeLang = (fout: unknown): boolean => heeftCode(fout, '57014');

/**
 * Voert het werk uit; een `55P03` wordt `MeldingBezet`. Bewust zonder `cause`: de fout van pg kan een waarde uit
 * een query noemen. Postgres heeft de transactie al afgebroken, dus er is niets geschreven.
 */
export async function vertaalLockTimeout<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    if (isLockTimeout(fout)) throw new MeldingBezet();
    throw fout;
  }
}
