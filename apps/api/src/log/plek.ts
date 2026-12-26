import { join, sep } from 'node:path';

// De plek in de code van een fout (AUD-009; ADR-0003, aanvulling 2026-12-25). De stack van JavaScript begint met de melding, en die kan een BSN of
// een adres bevatten. Daarom gaat de melding er eerst uit, en komt er daarna alleen in wat precies de vorm van een plek heeft: een bestand
// van de app of van een pakket, met een regelnummer.
// De BFF en de API hebben elk dit bestand, want ze delen geen code (ADR-0018). `apps/bff/src/log/log.test.ts` bewaakt dat ze gelijk zijn.

/** De map van de code: `dist` in het image, `src` in een test. */
const WORTEL = join(import.meta.dirname, '..') + sep;
const PAKKET = `${sep}node_modules${sep}`;
const PLEK = /^\s+at (?:.* \()?(?:file:\/\/)?(\/[\w./@+-]+):(\d+):\d+\)?$/;
const HOOGSTENS = 5;

/** De regels van de stack onder de melding, of niets als de melding er niet uit te halen is. */
function onderDeMelding(fout: Error): string[] {
  const { stack, message } = fout;
  if (stack === undefined) return [];
  const begin = stack.indexOf(message);
  return begin === -1 ? [] : stack.slice(begin + message.length).split('\n');
}

/**
 * Hoogstens vijf plekken, de binnenste eerst, zoals `wmo-melding/adapters/database/melding-opslag.js:120`. Kwam er geen eigen code aan te pas,
 * dan de plekken in het pakket, zoals `pg/lib/client.js:132`.
 */
export function plekVan(fout: unknown): string[] {
  if (!(fout instanceof Error)) return [];
  const eigen: string[] = [];
  const pakket: string[] = [];
  for (const regel of onderDeMelding(fout)) {
    const [, pad, nummer] = PLEK.exec(regel) ?? [];
    if (pad === undefined) continue;
    const inPakket = pad.lastIndexOf(PAKKET);
    if (inPakket !== -1) pakket.push(`${pad.slice(inPakket + PAKKET.length)}:${nummer}`);
    else if (pad.startsWith(WORTEL)) eigen.push(`${pad.slice(WORTEL.length)}:${nummer}`);
  }
  // Kysely zet de stack van de aanroep onder die van de fout, dus een plek kan er twee keer in staan.
  return [...new Set(eigen.length > 0 ? eigen : pakket)].slice(0, HOOGSTENS);
}
