import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Elk bestand in een domeinlaag noemt het regel-ID van de regel die het uitvoert, en dat ID bestaat
// (.claude/rules/domein.md; drift-check #134, punt 2). Een hulpbestand zonder eigen regel staat in
// HULPBESTANDEN, met de reden.
const src = new URL('./', import.meta.url);
const context = new URL('../../../docs/context/wmo-melding/', import.meta.url);

const HULPBESTANDEN: Record<string, string> = {
  'wmo-melding/domain/kalenderdatum.ts':
    'het type Kalenderdatum en rekenen met dagen; de regels staan bij wie het gebruikt',
};

const REGEL_ID = /\bR-(?:\d{3}|VB\d+)\b/g;

const domeinbestanden = readdirSync(fileURLToPath(src), { recursive: true, encoding: 'utf8' })
  .map((pad) => pad.split('\\').join('/'))
  .filter((pad) => /(^|\/)domain\/[^/]+\.ts$/.test(pad) && !pad.endsWith('.test.ts'))
  .sort();

/** De regel-ID's die bestaan: een kop `## R-NNN` in regels.md, of een rij `| R-VBn |` in besluiten-briefing-b.md. */
function bestaandeRegelIds(): Set<string> {
  const regels = readFileSync(new URL('regels.md', context), 'utf8');
  const briefingB = readFileSync(new URL('besluiten-briefing-b.md', context), 'utf8');
  return new Set([
    ...[...regels.matchAll(/^## (R-\d{3}) /gm)].map((m) => m[1] ?? ''),
    ...[...briefingB.matchAll(/^\| (R-VB\d+) \|/gm)].map((m) => m[1] ?? ''),
  ]);
}

describe('regel-ID in elk domeinbestand (.claude/rules/domein.md)', () => {
  it('de domeinlagen zijn gevonden', () => {
    expect(domeinbestanden).toContain('wmo-melding/domain/onderzoekstermijn.ts');
    expect(domeinbestanden).toContain('personen/domain/koppelen.ts');
  });

  it('elk hulpbestand bestaat nog', () => {
    for (const pad of Object.keys(HULPBESTANDEN)) expect(domeinbestanden).toContain(pad);
  });

  it.each(domeinbestanden.filter((pad) => !(pad in HULPBESTANDEN)))('%s noemt een regel-ID', (pad) => {
    expect(readFileSync(new URL(pad, src), 'utf8').match(REGEL_ID) ?? []).not.toEqual([]);
  });

  it('elk genoemd regel-ID bestaat in regels.md of besluiten-briefing-b.md', () => {
    const bestaand = bestaandeRegelIds();
    const onbekend = domeinbestanden.flatMap((pad) =>
      [...new Set(readFileSync(new URL(pad, src), 'utf8').match(REGEL_ID) ?? [])]
        .filter((id) => !bestaand.has(id))
        .map((id) => `${pad}: ${id}`),
    );
    expect(onbekend).toEqual([]);
  });
});
