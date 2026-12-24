import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOMEINEN, type Domein } from './autorisatie/domain/doelomschrijving.js';

// De grens tussen de domeinen (ADR-0042, optie 1A; dreigingsmodel `jeugd.md` JG-I6): code van het ene domein importeert
// niets van het andere en noemt geen tabel van het andere. Beide kanten. De gedeelde modules (audit, archief, beheer,
// personen, autorisatie) en de samenstelling in app.module.ts vallen erbuiten: die kennen de domeinen wel.

const MODULES: Readonly<Record<Domein, readonly string[]>> = {
  wmo: ['wmo-melding', 'wmo-aanvraag'],
  jeugd: ['jeugd'],
};

/** Gedeelde modules die geen enkel domein kennen: een domein sluit zich bij ze aan, niet andersom (ADR-0044, optie 1A). */
const GEDEELDE_MODULES = ['berichtenverkeer', 'kennisgeving', 'kalender', 'intrekking'];

/** Tabellen die bij geen domein horen. Een tabel van Jeugd begint met `jeugd`; elke andere is van de Wmo. */
const GEDEELDE_TABELLEN = [
  'audit',
  'team',
  'teamlid',
  'medewerker',
  'team_geschiedenis',
  'teamlid_geschiedenis',
  'medewerker_geschiedenis',
  'herkomst',
  'persoon',
  'afwezigheid',
  'gemeente_instelling',
  'aanbieder',
  'instemming_portaal',
  'kennisgevingvoorkeur',
  'kennisgeving_opnieuw_instellen',
  'bewaarcategorie',
  'vernietigingsoordeel',
  'vernietigingsverklaring',
  'te_vernietigen_object',
  'nagebootste_gezagsbron_aanwijzing',
];

const hier = import.meta.dirname;

const tabellen = [
  ...(/export interface Schema \{([\s\S]*?)\n\}/
    .exec(readFileSync(join(hier, 'database/schema.ts'), 'utf8'))?.[1]
    ?.matchAll(/^ {2}(\w+):/gm) ?? []),
].map((m) => m[1] ?? '');

const domeinVanTabel = (tabel: string): Domein | null =>
  GEDEELDE_TABELLEN.includes(tabel) ? null : tabel.startsWith('jeugd') ? 'jeugd' : 'wmo';

interface Bestand {
  /** Het pad vanaf `src`, met `/`. */
  readonly pad: string;
  readonly tekst: string;
}

/** Wat in dit bestand over de grens gaat: een import uit, of een tabel van, een ander domein dan het eigen (null: elk domein). */
function overtredingen(domein: Domein | null, { pad, tekst }: Bestand, alleTabellen: readonly string[]): string[] {
  const ander = DOMEINEN.filter((d) => d !== domein);
  const imports = [...tekst.matchAll(/(?:from|import|mock)\s*\(?\s*'(\.[^']+)'/g)]
    .map((m) => join(dirname(pad), m[1] ?? '').replaceAll('\\', '/'))
    .filter((doel) => ander.some((d) => MODULES[d].some((module) => doel.startsWith(`${module}/`))));
  const genoemd = [
    ...tekst.matchAll(
      /(?:\b(?:from|join|into|update)\s+|(?:From|Join|Into|Table|Exists)\(\s*')(?:public\.)?([a-z_]+)\b/g,
    ),
  ]
    .map((m) => m[1] ?? '')
    .filter((naam) => alleTabellen.includes(naam))
    .filter((naam) => {
      const van = domeinVanTabel(naam);
      return van !== null && van !== domein;
    });
  return [
    ...[...new Set(imports)].map((i) => `${pad}: importeert ${i}`),
    ...[...new Set(genoemd)].map((t) => `${pad}: noemt de tabel ${t}`),
  ];
}

const lees = (map: string): Bestand[] =>
  readdirSync(map, { withFileTypes: true }).flatMap((e) => {
    const pad = join(map, e.name);
    if (e.isDirectory()) return lees(pad);
    return e.name.endsWith('.ts')
      ? [{ pad: relative(hier, pad).replaceAll('\\', '/'), tekst: readFileSync(pad, 'utf8') }]
      : [];
  });

function bestandenVan(domein: Domein): Bestand[] {
  return MODULES[domein]
    .map((module) => join(hier, module))
    .filter((map) => existsSync(map))
    .flatMap(lees);
}

describe('de grens tussen de domeinen (ADR-0042)', () => {
  it('de tabellen en de modules van de Wmo zijn gevonden, en elke gedeelde tabel bestaat', () => {
    expect(tabellen).toContain('melding');
    expect(bestandenVan('wmo').length).toBeGreaterThan(50);
    expect(tabellen).toContain('jeugdaanvraag');
    expect(bestandenVan('jeugd').length).toBeGreaterThan(10);
    expect(GEDEELDE_TABELLEN.filter((t) => !tabellen.includes(t))).toEqual([]);
  });

  it.each(DOMEINEN)('%s importeert niets van een ander domein en noemt er geen tabel van', (domein) => {
    expect(bestandenVan(domein).flatMap((b) => overtredingen(domein, b, tabellen))).toEqual([]);
  });

  it.each(GEDEELDE_MODULES)(
    'de gedeelde module %s importeert van geen enkel domein iets en noemt er geen tabel van',
    (module) => {
      const bestanden = lees(join(hier, module));
      expect(bestanden.length).toBeGreaterThan(0);
      expect(bestanden.flatMap((b) => overtredingen(null, b, tabellen))).toEqual([]);
    },
  );

  describe('de regel zelf, op verzonnen bestanden', () => {
    const alle = [...tabellen, 'jeugdaanvraag'];
    const jeugd = (tekst: string) => overtredingen('jeugd', { pad: 'jeugd/application/x.ts', tekst }, alle);
    const wmo = (tekst: string) => overtredingen('wmo', { pad: 'wmo-melding/application/x.ts', tekst }, alle);

    it.each([
      `import { x } from '../../wmo-melding/domain/status.js';`,
      `import '../../wmo-aanvraag/domain/beslistermijn.js';`,
      `const x = await import('../../wmo-melding/domain/status.js');`,
    ])('Jeugd mag niet: %s', (tekst) => {
      expect(jeugd(tekst)).toHaveLength(1);
    });

    it.each([
      `trx.selectFrom('melding').select('id')`,
      `trx.insertInto('taak').values(x)`,
      `trx.updateTable('bericht')`,
      `q.innerJoin('betrokkenheid', 'a', 'b')`,
      'sql`select 1 from public.melding where id = ${id}`',
      'sql`delete from taak`',
    ])('Jeugd mag geen tabel van de Wmo noemen: %s', (tekst) => {
      expect(jeugd(tekst)).toHaveLength(1);
    });

    it('de Wmo mag niets van Jeugd', () => {
      expect(wmo(`import { x } from '../../jeugd/domain/gezag.js';`)).toEqual([
        'wmo-melding/application/x.ts: importeert jeugd/domain/gezag.js',
      ]);
      expect(wmo(`trx.selectFrom('jeugdaanvraag')`)).toEqual([
        'wmo-melding/application/x.ts: noemt de tabel jeugdaanvraag',
      ]);
    });

    it('het eigen domein en wat gedeeld is, mag', () => {
      const gedeeld = `import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
        trx.selectFrom('persoon'); trx.insertInto('audit');`;
      expect(jeugd(`${gedeeld} trx.selectFrom('jeugdaanvraag'); import { y } from '../domain/y.js';`)).toEqual([]);
      expect(wmo(`${gedeeld} trx.selectFrom('melding');`)).toEqual([]);
    });
  });
});
