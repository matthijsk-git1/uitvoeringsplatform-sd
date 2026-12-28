import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Het draaiboek (docs/draaiboeken/storingen.md, AUD-009) noemt teksten uit de log. Verandert een tekst in de code, dan zoekt een
// beheerder bij een storing naar iets dat er niet meer staat. Daarom: elke tekst achter "In de log" komt letterlijk voor in de code.

const wortel = new URL('../../../../', import.meta.url).pathname;
const draaiboek = readFileSync(join(wortel, 'docs/draaiboeken/storingen.md'), 'utf8');

const bronnen = ['apps/api/src', 'apps/bff/src'].flatMap((map) =>
  readdirSync(join(wortel, map), { recursive: true, encoding: 'utf8' })
    .filter((pad) => pad.endsWith('.ts') && !pad.endsWith('.test.ts'))
    .map((pad) => readFileSync(join(wortel, map, pad), 'utf8')),
);

/** De teksten tussen accenten in een punt dat met "In de log" begint, tot het volgende punt. */
const teksten = [...draaiboek.matchAll(/^- \*\*In de log[^\n]*(?:\n {2}[^\n]*)*/gm)].flatMap(([punt]) =>
  [...punt.matchAll(/`([^`]+)`/g)].map(([, tekst]) => tekst!),
);

describe('het draaiboek bij een storing', () => {
  it('noemt teksten uit de log', () => {
    expect(teksten.length).toBeGreaterThan(10);
  });

  it.each(teksten)('"%s" staat zo in de code', (tekst) => {
    expect(bronnen.some((bron) => bron.includes(tekst))).toBe(true);
  });
});
