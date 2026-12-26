// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AANVULSTANDEN, BIJSTANDSSTANDEN, DOCUMENTSOORTEN, LEEFVORMEN, REDENEN_BUITEN_DE_ROUTE } from './bff/inkomen';

// De vaste waarden van de werkplek zijn die van de API (ADR-0028). Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const domein = (bestand: string) =>
  readFileSync(new URL(`../../api/src/inkomen/domain/${bestand}.ts`, import.meta.url), 'utf8');

/** De waarden tussen aanhalingstekens in `export const <naam> = [...]` of `export type <naam> = ...;`. */
const waarden = (bestand: string, naam: string): string[] =>
  [
    ...(new RegExp(`export (?:const|type) ${naam}\\s*=([^;]*);`).exec(domein(bestand))?.[1] ?? '').matchAll(
      /'([^']*)'/g,
    ),
  ].map((m) => m[1] ?? '');

describe('de vaste waarden van bijzondere bijstand', () => {
  it.each([
    ['toewijzen', 'Inkomensstand', BIJSTANDSSTANDEN],
    ['route', 'REDENEN_BUITEN_DE_ROUTE', REDENEN_BUITEN_DE_ROUTE],
    ['route', 'LEEFVORMEN', LEEFVORMEN],
    ['document', 'INKOMENSDOCUMENTSOORTEN', DOCUMENTSOORTEN],
    ['aanvulling', 'Aanvulstand', AANVULSTANDEN],
  ])('%s: %s', (bestand, naam, keuzes) => {
    expect([...keuzes]).toEqual(waarden(bestand, naam));
  });
});
