// De log van de BFF, zoals die van de API (`apps/api/src/log/log.ts`; ADR-0003, aanvulling 2026-11-12): elke regel
// begint met de gemeente, en van een fout komen alleen de naam en de code in de regel, nooit de melding. Een eigen
// kopie: de BFF en de API delen geen code (ADR-0018). De gemeente komt uit de sessie, nooit uit de URL.

/** Voor een regel die niet bij één gemeente hoort, zoals een verzoek zonder sessie. Een gemeentenaam begint met een letter. */
export const GEEN_GEMEENTE = '-';

// Een naam of code ziet eruit als een woord (`TypeError`, `ECONNRESET`). Anders laten we hem weg.
const WOORD = /^[\w.-]{1,64}$/;

/** De naam van de fout en een eventuele code, zoals `TypeError (ECONNRESET)`. Bij een niet-Error de soort. */
export function soortVan(fout: unknown): string {
  const naam = fout instanceof Error ? (WOORD.test(fout.name) ? fout.name : 'Error') : typeof fout;
  const code =
    typeof fout === 'object' && fout !== null && 'code' in fout && WOORD.test(String(fout.code))
      ? ` (${String(fout.code)})`
      : '';
  return `${naam}${code}`;
}

/** De regel: de gemeente, de tekst en bij een fout de soort ervan. */
export function logregel(gemeente: string, tekst: string, ...fout: [] | [unknown]): string {
  return fout.length === 0 ? `${gemeente}: ${tekst}` : `${gemeente}: ${tekst}: ${soortVan(fout[0])}`;
}

/** Een fout in de log van de BFF, naar stderr. De enige plek in de BFF die naar console schrijft. */
export function logFout(gemeente: string, tekst: string, fout: unknown): void {
  // eslint-disable-next-line no-console -- de enige weg naar de log in de BFF; de regel komt uit logregel
  console.error(logregel(gemeente, tekst, fout));
}
