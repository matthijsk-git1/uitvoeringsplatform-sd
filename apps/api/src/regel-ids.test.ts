import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Elk bestand in een domeinlaag noemt het regel-ID van de regel die het uitvoert, en dat ID bestaat
// (.claude/rules/domein.md; drift-check #134, punt 2). Een hulpbestand zonder eigen regel staat in
// HULPBESTANDEN, met de reden.
const src = new URL('./', import.meta.url);
const contexten = new URL('../../../docs/context/', import.meta.url);
const context = new URL('wmo-melding/', contexten);

// Elke context met een eigen regels.md. De nummers lopen door over de contexten heen (PL1 in
// docs/ontwerp/plan-stap-8-en-9.md, ST1 in plan-stap-10.md): een nummer staat in precies één van deze bestanden.
const REGELBESTANDEN = [
  'wmo-melding/regels.md',
  'wmo-aanvraag/regels.md',
  'archief/regels.md',
  'jeugd/regels.md',
  'inkomen/regels.md',
];

const HULPBESTANDEN: Record<string, string> = {
  'kalender/domain/kalenderdatum.ts':
    'het type Kalenderdatum en rekenen met dagen; de regels staan bij wie het gebruikt',
};

const REGEL_ID = /\bR-(?:\d{3}|VB\d+)\b/g;

const domeinbestanden = readdirSync(fileURLToPath(src), { recursive: true, encoding: 'utf8' })
  .map((pad) => pad.split('\\').join('/'))
  .filter((pad) => /(^|\/)domain\/[^/]+\.ts$/.test(pad) && !pad.endsWith('.test.ts'))
  .sort();

/** De regel-ID's uit de koppen `## R-NNN` van één regels.md, in de volgorde van het bestand. */
function regelIdsUitKoppen(tekst: string): string[] {
  return [...tekst.matchAll(/^## (R-\d{3}) /gm)].map((m) => m[1] ?? '');
}

/** Per regels.md de regel-ID's uit de koppen. */
function regelIdsPerBestand(): Record<string, string[]> {
  return Object.fromEntries(
    REGELBESTANDEN.map((pad) => [pad, regelIdsUitKoppen(readFileSync(new URL(pad, contexten), 'utf8'))]),
  );
}

/** Elk regel-ID dat meer dan eens is uitgegeven, met de bestanden waarin het staat. */
function dubbeleRegelIds(perBestand: Record<string, string[]>): string[] {
  const plekken = new Map<string, string[]>();
  for (const [pad, ids] of Object.entries(perBestand)) {
    for (const id of ids) plekken.set(id, [...(plekken.get(id) ?? []), pad]);
  }
  return [...plekken]
    .filter(([, paden]) => paden.length > 1)
    .map(([id, paden]) => `${id}: ${paden.join(', ')}`)
    .sort();
}

/** De regel-ID's die bestaan: een kop `## R-NNN` in een regels.md, of een rij `| R-VBn |` in besluiten-briefing-b.md. */
function bestaandeRegelIds(): Set<string> {
  const briefingB = readFileSync(new URL('besluiten-briefing-b.md', context), 'utf8');
  return new Set([
    ...Object.values(regelIdsPerBestand()).flat(),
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

  it('elke context heeft regels', () => {
    const perBestand = regelIdsPerBestand();
    expect(perBestand['wmo-melding/regels.md']).toContain('R-001');
    expect(perBestand['wmo-aanvraag/regels.md']).toContain('R-025');
    expect(perBestand['archief/regels.md']).toContain('R-034');
    expect(perBestand['jeugd/regels.md']).toContain('R-037');
    expect(perBestand['inkomen/regels.md']).toContain('R-060');
  });

  it('een regel-ID is één keer uitgegeven, over alle contexten heen', () => {
    expect(dubbeleRegelIds(regelIdsPerBestand())).toEqual([]);
  });

  it('een nummer dat in twee bestanden staat, of twee keer in één bestand, wordt gemeld', () => {
    expect(
      dubbeleRegelIds({
        'a/regels.md': regelIdsUitKoppen('## R-001 Een\n\n## R-002 Twee\n\n## R-002 Nog eens\n'),
        'b/regels.md': regelIdsUitKoppen('## R-001 Dezelfde\n\n## R-003 Drie\n'),
      }),
    ).toEqual(['R-001: a/regels.md, b/regels.md', 'R-002: a/regels.md, a/regels.md']);
  });

  it('elk genoemd regel-ID bestaat in een regels.md of in besluiten-briefing-b.md', () => {
    const bestaand = bestaandeRegelIds();
    const onbekend = domeinbestanden.flatMap((pad) =>
      [...new Set(readFileSync(new URL(pad, src), 'utf8').match(REGEL_ID) ?? [])]
        .filter((id) => !bestaand.has(id))
        .map((id) => `${pad}: ${id}`),
    );
    expect(onbekend).toEqual([]);
  });
});
