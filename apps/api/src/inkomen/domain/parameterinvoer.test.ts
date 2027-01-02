import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Parameternaam, Parameterrij } from './parameters.js';
import { rij, VLIETDORP } from './parameters.testhulp.js';
import {
  aandacht,
  blijftGelden,
  invoerfouten,
  nieuweRijen,
  type Parameterinvoer,
  teHoogDrempelbedrag,
} from './parameterinvoer.js';

// R-065 en R-066, ADR-0048: bedragen en percentages invoeren. Er komt alleen iets bij; er verandert nooit een rij.

const invoer = (naam: Parameternaam, waarde: number, van = '2027-01-01', tot = '2027-06-30'): Parameterinvoer => ({
  naam,
  waarde,
  geldtVan: kalenderdatum(van),
  geldtTotEnMet: kalenderdatum(tot),
  bron: 'B-076',
});
const staand = (i: Parameterinvoer, id: string, geregistreerdOp = '2026-12-20T09:00:00Z'): Parameterrij => ({
  ...i,
  id,
  vervalt: false,
  geregistreerdOp: new Date(geregistreerdOp),
});

const LANDELIJK = [
  invoer('norm alleenstaande', 144_805),
  invoer('vermogensgrens alleenstaande', 826_500),
  invoer('norm gehuwden', 206_863),
  invoer('vermogensgrens gehuwden', 1_653_000),
  invoer('drempelbedrag', 18_100),
];

describe('invoerfouten', () => {
  it('een complete lijst heeft geen fouten, ook niet met twee perioden die op elkaar aansluiten', () => {
    expect(invoerfouten(LANDELIJK, 'landelijk')).toEqual([]);
    expect(
      invoerfouten([...LANDELIJK, invoer('norm alleenstaande', 146_000, '2027-07-01', '2027-12-31')], 'landelijk'),
    ).toEqual([]);
  });

  it.each<[string, readonly Parameterinvoer[], string]>([
    [
      'een naam van het andere niveau: een gemeente kan de norm niet overschrijven',
      [...LANDELIJK, invoer('draagkrachtpercentage', 5_000)],
      'draagkrachtpercentage is van niveau gemeente, niet landelijk',
    ],
    ['een verplichte naam ontbreekt', LANDELIJK.slice(1), 'norm alleenstaande ontbreekt'],
    [
      'een onmogelijke waarde',
      [invoer('norm alleenstaande', -1), ...LANDELIJK.slice(1)],
      'norm alleenstaande ligt tussen 0 en 2147483647 (centen)',
    ],
    [
      'een einde vóór het begin',
      [invoer('norm alleenstaande', 1, '2027-02-01', '2027-01-31'), ...LANDELIJK.slice(1)],
      'norm alleenstaande vanaf 2027-02-01: het einde ligt vóór het begin',
    ],
    [
      'twee rijen voor dezelfde dag, ook als het er maar één is',
      [...LANDELIJK, invoer('norm alleenstaande', 146_000, '2027-06-30', '2027-12-31')],
      'norm alleenstaande: de perioden vanaf 2027-01-01 en vanaf 2027-06-30 overlappen',
    ],
  ])('%s', (_, rijen, fout) => {
    expect(invoerfouten(rijen, 'landelijk')).toEqual([fout]);
  });

  it('het eigen drempelbedrag van een gemeente mag ontbreken', () => {
    const beleid = VLIETDORP.filter((r) => !LANDELIJK.some((l) => l.naam === r.naam));
    expect(invoerfouten(beleid, 'gemeente')).toEqual([]);
  });
});

describe('nieuweRijen', () => {
  it('in een lege database is alles nieuw, en daarna niets meer', () => {
    expect(nieuweRijen([], LANDELIJK)).toEqual(LANDELIJK);
    expect(
      nieuweRijen(
        LANDELIJK.map((l, i) => staand(l, String(i))),
        LANDELIJK,
      ),
    ).toEqual([]);
  });

  it.each([
    ['een andere waarde', { waarde: 144_905 }],
    ['een andere bron', { bron: 'B-099' }],
    ['een ander einde', { geldtTotEnMet: kalenderdatum('2027-12-31') }],
  ])('%s is een correctie: een nieuwe rij', (_, anders) => {
    const norm = invoer('norm alleenstaande', 144_805);
    expect(nieuweRijen([staand(norm, 'oud')], [{ ...norm, ...anders }])).toEqual([{ ...norm, ...anders }]);
  });

  it('een correctie terugdraaien is ook een nieuwe rij: de laatst geregistreerde telt', () => {
    const eerst = invoer('norm alleenstaande', 144_805);
    const rijen = [
      staand(eerst, 'eerst'),
      staand(invoer('norm alleenstaande', 144_905), 'correctie', '2027-02-01T09:00:00Z'),
    ];
    expect(nieuweRijen(rijen, [eerst])).toEqual([eerst]);
  });
});

describe('blijftGelden', () => {
  it('noemt een rij die nog telt en niet in de lijst staat, en geen rij die door een correctie is vervangen', () => {
    const vorige = staand(invoer('norm alleenstaande', 140_000, '2026-07-01', '2026-12-31'), 'vorige');
    const fout = staand(invoer('norm alleenstaande', 1), 'fout');
    const goed = staand(invoer('norm alleenstaande', 144_805), 'goed', '2027-01-02T09:00:00Z');
    expect(blijftGelden([vorige, fout, goed], LANDELIJK).map((r) => r.id)).toEqual(['vorige']);
  });
});

describe('aandacht: wat er de komende dertig dagen niet meer geldt (ADR-0048)', () => {
  const norm = staand(invoer('norm alleenstaande', 144_805), 'h1');
  const over = (dag: string, rijen: readonly Parameterrij[]) =>
    aandacht(rijen, ['norm alleenstaande'], kalenderdatum(dag));

  it.each([
    ['2027-05-31', []],
    ['2027-06-01', [{ naam: 'norm alleenstaande', soort: 'loopt af', dag: '2027-06-30' }]],
    ['2027-06-30', [{ naam: 'norm alleenstaande', soort: 'loopt af', dag: '2027-06-30' }]],
    ['2027-07-01', [{ naam: 'norm alleenstaande', soort: 'ontbreekt' }]],
    ['2026-12-26', [{ naam: 'norm alleenstaande', soort: 'begint nog', dag: '2027-01-01' }]],
  ])('op %s', (dag, verwacht) => {
    expect(over(dag, [norm])).toEqual(verwacht);
  });

  it('een rij die aansluit, telt mee; een gat van één dag niet', () => {
    const aansluitend = staand(invoer('norm alleenstaande', 1, '2027-07-01', '2027-12-31'), 'h2');
    const gat = staand(invoer('norm alleenstaande', 1, '2027-07-02', '2027-12-31'), 'gat');
    expect(over('2027-06-15', [norm, aansluitend])).toEqual([]);
    expect(over('2027-06-15', [norm, gat])).toEqual([
      { naam: 'norm alleenstaande', soort: 'loopt af', dag: '2027-06-30' },
    ]);
  });
});

describe('teHoogDrempelbedrag (J7)', () => {
  const landelijk = [rij('drempelbedrag', 18_100)];
  it.each([
    ['lager', 10_000, '2027-01-01', false],
    ['gelijk', 18_100, '2027-01-01', false],
    ['hoger', 18_101, '2027-01-01', true],
    ['hoger, in een periode zonder landelijk bedrag: het rekenen toetst het opnieuw', 18_101, '2027-07-01', false],
  ])('%s', (_, waarde, van, teHoog) => {
    const eigen = invoer('eigen drempelbedrag', waarde, van, '2027-12-31');
    expect(teHoogDrempelbedrag(landelijk, [eigen])).toEqual(teHoog ? [eigen] : []);
  });

  it('een landelijk bedrag dat door een correctie is vervangen, telt niet', () => {
    const correctie = rij('drempelbedrag', 20_000, { id: 'nieuw', geregistreerdOp: new Date('2027-01-05T09:00:00Z') });
    expect(teHoogDrempelbedrag([...landelijk, correctie], [invoer('eigen drempelbedrag', 19_000)])).toEqual([]);
  });
});
