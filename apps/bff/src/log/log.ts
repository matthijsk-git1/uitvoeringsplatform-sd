import { plekVan } from './plek.js';
import { huidigVerzoek } from './verzoeknummer.js';

// De log van de BFF, zoals die van de API (`apps/api/src/log/log.ts`; ADR-0003, aanvullingen 2026-11-12 en 2026-12-25): elke regel is JSON met
// tijd, niveau, gemeente en verzoeknummer, en van een fout komen alleen de naam, de code en de plek in de code erin, nooit de melding. Een
// eigen kopie: de BFF en de API delen geen code (ADR-0018). De gemeente komt uit de sessie, nooit uit de URL.

/** Voor een regel die niet bij één gemeente hoort, zoals een verzoek zonder sessie. Een gemeentenaam begint met een letter. */
export const GEEN_GEMEENTE = '-';

// Een naam of code ziet eruit als een woord (`TypeError`, `ECONNRESET`). Anders laten we hem weg.
const WOORD = /^[\w.-]{1,64}$/;

const codeVan = (fout: unknown): string | undefined =>
  typeof fout === 'object' && fout !== null && 'code' in fout && WOORD.test(String(fout.code))
    ? String(fout.code)
    : undefined;

/**
 * De naam van de fout en een eventuele code, zoals `TypeError (ECONNRESET)`. Heeft een fout zelf geen code, dan die van de oorzaak: `fetch`
 * geeft een `TypeError` met de fout van de verbinding als oorzaak. Bij een niet-Error de soort.
 */
export function soortVan(fout: unknown): string {
  const naam = fout instanceof Error ? (WOORD.test(fout.name) ? fout.name : 'Error') : typeof fout;
  const code = codeVan(fout) ?? (fout instanceof Error ? codeVan(fout.cause) : undefined);
  return code === undefined ? naam : `${naam} (${code})`;
}

type Niveau = 'info' | 'waarschuwing' | 'fout';

/** De regel als JSON; de velden en hun volgorde zijn die van de API. */
export function logregel(niveau: Niveau, gemeente: string, tekst: string, ...fout: [] | [unknown]): string {
  const verzoek = huidigVerzoek();
  const plek = plekVan(fout[0]);
  return JSON.stringify({
    tijd: new Date().toISOString(),
    niveau,
    gemeente,
    tekst,
    ...(fout.length > 0 && { soort: soortVan(fout[0]) }),
    ...(verzoek !== undefined && { verzoek }),
    ...(plek.length > 0 && { plek }),
  });
}

// De enige plek in de BFF die naar console schrijft.
/* eslint-disable no-console */
export const log = {
  info: (gemeente: string, tekst: string): void => console.log(logregel('info', gemeente, tekst)),
  waarschuwing: (gemeente: string, tekst: string): void => console.warn(logregel('waarschuwing', gemeente, tekst)),
  /** Met de fout erbij komen de soort en de plek in de regel; de melding van de fout nooit. */
  fout: (gemeente: string, tekst: string, ...fout: [] | [unknown]): void =>
    console.error(logregel('fout', gemeente, tekst, ...fout)),
};
/* eslint-enable no-console */
