import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Bestand, doelVan, lees, verwijzingen } from '../testhulp/grenzen.testhulp.js';
import { WMO_TABELLEN } from '../testhulp/wmo-tabellen.testhulp.js';

// De grens tussen de twee modules van de Wmo (ADR-0037, optie 1A en de aanvulling van 2026-12-30), beide kanten op: lezen mag volgens de
// lijsten hieronder, schrijven in een tabel doet alleen de module die haar bezit. Iets nieuws nodig van de andere kant? Dan komt het
// op de lijst hier én in het ADR; wat niemand meer gebruikt, gaat eraf. De grens met de andere domeinen staat in `domeingrenzen.test.ts`.

type Module = keyof typeof WMO_TABELLEN;
const MODULES = ['wmo-melding', 'wmo-aanvraag'] as const satisfies readonly Module[];
const ANDER: Readonly<Record<Module, Module>> = { 'wmo-melding': 'wmo-aanvraag', 'wmo-aanvraag': 'wmo-melding' };

/** De tabellen van de andere module die een adapter van deze module zelf mag lezen. */
const LEEST_TABELLEN: Readonly<Record<Module, readonly string[]>> = {
  // Voor de werkvoorraad, de afgeleide taken, de stappen en "wie zag mijn gegevens": in één query, zonder lus per melding.
  'wmo-melding': [
    'aanvraag',
    'aanvraagintrekking',
    'aanvulverzoek',
    'aanvulontvangst',
    'conceptbeschikking',
    'aanbieding',
    'toets',
    'beschikking',
    'beschikking_verzending',
    'toewijzing_aanbieder',
    'uitgaand_bericht',
    'retourbericht',
  ],
  // Niets: alles loopt via de bestanden hieronder.
  'wmo-aanvraag': [],
};

/** De bestanden van de andere module die deze module mag importeren. */
const GEBRUIKT_BESTANDEN: Readonly<Record<Module, readonly string[]>> = {
  'wmo-melding': [
    'domain/beslistermijn.js',
    'domain/conceptbeschikking.js',
    'domain/termijnstatus-beslistermijn.js',
    'adapters/database/aangeboden-lezen.js',
    'adapters/database/aanvulling-lezen.js',
    'adapters/database/producten-lezen.js',
    'adapters/database/uitstel-lezen.js',
  ],
  'wmo-aanvraag': [
    'domain/meldingsdatum.js',
    'domain/reactie.js',
    'domain/taak.js',
    'domain/verslag.js',
    // De poort: lezen, vergrendelen en alles wat de aanvraag in de melding laat schrijven.
    'application/meldingpoort.js',
    // De toegang tot de zaak, de kop van de zaak, en de fouten en typen die daarbij horen.
    'application/client-van-de-zaak.js',
    'application/eigen-zaak-inzien.js',
    'application/melding-herverdelen.js',
    'application/melding-inzien.js',
    'application/poorten.js',
    'application/werkvoorraad-regel.js',
    'application/zaakkop.js',
    'adapters/database/meldingpoort.js',
    'adapters/database/portaal-opslag.js',
    // De taak `retourbericht`, voor de verzender: die draait met een eigen databaserol en kan de poort niet gebruiken.
    'adapters/database/retourtaak-opslag.js',
    'adapters/database/verslagversies-lezen.js',
    // Of een zaak gesloten is (R-092), voor de lijst Besluiten.
    'adapters/database/zaakeinde.js',
    'adapters/http/werkvoorraad.controller.js',
  ],
};

const ALLE_TABELLEN = Object.values(WMO_TABELLEN).flat();
const bestanden = MODULES.flatMap((m) => lees(join(import.meta.dirname, '..'), join(import.meta.dirname, '..', m)));
const moduleVan = (pad: string): Module | undefined => MODULES.find((m) => pad.startsWith(`${m}/`));
const isTest = (pad: string) => /\.(test|testhulp)\.ts$/.test(pad);

/** Wat dit bestand van de andere module gebruikt. Een test telt niet: die mag voor de opzet overal bij. */
function overDeGrens(bestand: Bestand) {
  const eigen = moduleVan(bestand.pad);
  if (eigen === undefined || isTest(bestand.pad)) return { eigen, importeert: [], leest: [], schrijft: [] };
  const ander = ANDER[eigen];
  const gevonden = verwijzingen(bestand, ALLE_TABELLEN);
  const vanAnder = (tabel: string) => (WMO_TABELLEN[ander] as readonly string[]).includes(tabel);
  return {
    eigen,
    importeert: gevonden.modules
      .map((m) => doelVan(bestand.pad, m))
      .filter((doel) => doel.startsWith(`${ander}/`))
      .map((doel) => doel.slice(ander.length + 1)),
    leest: gevonden.tabellen.filter((t) => vanAnder(t) && !gevonden.geschreven.includes(t)),
    schrijft: gevonden.geschreven.filter(vanAnder),
  };
}

function overtredingen(bestand: Bestand): string[] {
  const { eigen, importeert, leest, schrijft } = overDeGrens(bestand);
  if (eigen === undefined) return [];
  return [
    ...importeert
      .filter((i) => !GEBRUIKT_BESTANDEN[eigen].includes(i))
      .map((i) => `${bestand.pad}: importeert ${ANDER[eigen]}/${i}`),
    ...leest.filter((t) => !LEEST_TABELLEN[eigen].includes(t)).map((t) => `${bestand.pad}: leest ${t}`),
    ...schrijft.map((t) => `${bestand.pad}: schrijft in ${t}`),
  ];
}

describe('de grens tussen wmo-melding en wmo-aanvraag (ADR-0037)', () => {
  it('geen van beide gebruikt iets van de ander dat niet op de lijst staat, en schrijft in een tabel van de ander', () => {
    expect(bestanden.length).toBeGreaterThan(100);
    expect(bestanden.flatMap(overtredingen)).toEqual([]);
  }, 30_000);

  it.each(MODULES)('wat %s van de ander mag, gebruikt hij ook', (m) => {
    const gebruik = bestanden.map(overDeGrens).filter((g) => g.eigen === m);
    const uniek = (namen: readonly string[]) => [...new Set(namen)].sort();
    expect(uniek(gebruik.flatMap((g) => g.leest))).toEqual([...LEEST_TABELLEN[m]].sort());
    expect(uniek(gebruik.flatMap((g) => g.importeert))).toEqual([...GEBRUIKT_BESTANDEN[m]].sort());
  });

  describe('de regel zelf, op verzonnen bestanden', () => {
    const melding = (tekst: string) => overtredingen({ pad: 'wmo-melding/adapters/database/x.ts', tekst });
    const aanvraag = (tekst: string) => overtredingen({ pad: 'wmo-aanvraag/adapters/database/x.ts', tekst });

    it.each([
      `trx.insertInto('taak').values(x)`,
      `trx.updateTable('melding').set(x)`,
      `trx.deleteFrom('bericht')`,
      'sql`insert into taak (soort) values (${s})`',
      'sql`update "melding" set status = ${s}`',
      'sql`update only public.melding m set status = ${s}`',
      'sql`with weg as (delete from taak returning id) select 1`',
      'sql`truncate taak`',
      'sql`insert into ${sql.table("taak")} default values`',
      `sql.raw('delete from taak')`,
    ])('de aanvraag schrijft niet in een tabel van de melding: %s', (tekst) => {
      expect(aanvraag(tekst)).toEqual([expect.stringContaining(': schrijft in ')]);
    });

    it('de melding schrijft niet in een tabel van de aanvraag, ook niet in een tabel die hij mag lezen', () => {
      expect(melding(`trx.updateTable('aanvraag')`)).toEqual([
        'wmo-melding/adapters/database/x.ts: schrijft in aanvraag',
      ]);
      expect(melding(`trx.selectFrom('toets'); trx.insertInto('toets')`)).toHaveLength(1);
    });

    it('lezen mag alleen volgens de lijst', () => {
      expect(melding(`trx.selectFrom('aanvraag')`)).toEqual([]);
      expect(melding(`trx.selectFrom('verzendpoging')`)).toEqual([
        'wmo-melding/adapters/database/x.ts: leest verzendpoging',
      ]);
      expect(aanvraag(`trx.selectFrom('taak')`)).toHaveLength(1);
      expect(aanvraag('sql`select m.id from aanvraag a join melding m on m.id = a.melding`')).toHaveLength(1);
      expect(aanvraag(`trx.selectFrom('aanvraag'); trx.insertInto('toets'); trx.insertInto('audit')`)).toEqual([]);
    });

    it('een lock of een `on conflict` is geen schrijven, en een kolom uit een recordset is geen tabel', () => {
      expect(melding('sql`select a.id from aanvraag a for no key update of a`')).toEqual([]);
      expect(melding('sql`insert into taak (id) values (1) on conflict (id) do update set soort = 1`')).toEqual([]);
      expect(melding('sql`p(voorziening text, van date)`')).toEqual([]);
    });

    it('importeren mag alleen volgens de lijst', () => {
      expect(aanvraag(`import { x } from '../../../wmo-melding/adapters/database/meldingpoort.js';`)).toEqual([]);
      expect(aanvraag(`import { x } from '../../../wmo-melding/adapters/database/taak-opslag.js';`)).toHaveLength(1);
      expect(melding(`import { x } from '../../../wmo-aanvraag/application/vaststellen.js';`)).toHaveLength(1);
    });
  });
});
