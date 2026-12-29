import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  geplandNa,
  isGestopt,
  isNogNietIngegaan,
  isOpHuidigAanbod,
  isTeKiezen,
  isZelfdeAanbod,
  periodenUit,
  type Productrij,
  teKiezenOp,
  voorHulpOp,
  vroegsteLaatsteDag,
} from './aanbod.js';

// R-028 van wmo-aanvraag en R-043 van jeugd: tot wanneer een product nog wordt toegekend (AUD-071).
const DAG = kalenderdatum('2027-02-28');
const ERNA = kalenderdatum('2027-03-01');

describe('de laatste dag van een product (R-028, R-043)', () => {
  it.each([
    ['geen van beide stopt', null, null, null],
    ['alleen het product stopt', DAG, null, DAG],
    ['alleen de aanbieder stopt', null, DAG, DAG],
    ['het product stopt eerst', DAG, ERNA, DAG],
    ['de aanbieder stopt eerst', ERNA, DAG, DAG],
  ])('%s', (_naam, product, aanbieder, verwacht) => {
    expect(vroegsteLaatsteDag(product, aanbieder)).toBe(verwacht);
  });

  it.each([
    ['ingang op de laatste dag', DAG, DAG, false],
    ['ingang een dag later', DAG, ERNA, true],
    ['nog geen ingangsdatum', DAG, null, false],
    ['zonder laatste dag', null, ERNA, false],
  ])('gestopt bij het ingaan: %s', (_naam, laatsteDag, ingangsdatum, gestopt) => {
    expect(isGestopt(laatsteDag, ingangsdatum)).toBe(gestopt);
  });

  it.each([
    ['op de laatste dag nog wel', DAG, DAG, true],
    ['een dag later niet meer', DAG, ERNA, false],
    ['zonder laatste dag altijd', null, ERNA, true],
  ])('te kiezen: %s', (_naam, laatsteDag, vandaag, teKiezen) => {
    expect(isTeKiezen(laatsteDag, vandaag)).toBe(teKiezen);
  });
});

describe('wie de hulp levert, met welk product (R-028, R-043; ADR-0052, aanvulling 2026-12-28)', () => {
  const TOEN = { aanbieder: 'aanbieder-a', categorie: '01', code: 'VH01' };

  it.each([
    ['hetzelfde', {}, true],
    ['een andere aanbieder', { aanbieder: 'aanbieder-b' }, false],
    ['een andere categorie', { categorie: '02' }, false],
    ['een andere code', { code: 'VH02' }, false],
  ])('een aanbieding geldt voor het aanbod van toen: %s', (_naam, anders, geldt) => {
    const nu = { ...TOEN, ...anders };
    expect(isOpHuidigAanbod(TOEN, nu)).toBe(geldt);
    expect(isZelfdeAanbod(TOEN, nu)).toBe(geldt);
    // Van vóór migratie 0118: niet bekend wat er gold, dus er verandert niets.
    expect(isOpHuidigAanbod(null, nu)).toBe(true);
    expect(isOpHuidigAanbod(null, null)).toBe(true);
  });

  it('trok de gemeente het product in, dan geldt de aanbieding niet meer', () => {
    expect(isOpHuidigAanbod(TOEN, null)).toBe(false);
  });

  it('wie geen aanbod zag terwijl er een is, of andersom, zag iets anders', () => {
    expect(isZelfdeAanbod(null, null)).toBe(true);
    expect(isZelfdeAanbod(null, TOEN)).toBe(false);
    expect(isZelfdeAanbod(TOEN, null)).toBe(false);
  });
});

describe('welk product op een dag geldt (R-075 van wmo-melding)', () => {
  const dag = kalenderdatum;
  const rij = (volgnummer: number, geldtVan: string | null, anders: Partial<Productrij>): Productrij => ({
    volgnummer,
    aanbieder: 'aanbieder-vlietdorp',
    categorie: '02',
    code: 'VB01',
    geldtVan: geldtVan === null ? null : dag(geldtVan),
    laatsteDag: null,
    ingetrokken: false,
    ...anders,
  });
  const ZUID = { aanbieder: 'aanbieder-zuid', code: 'ZB01' };
  const RIJEN = [
    rij(1, null, {}),
    rij(2, '2027-03-01', { aanbieder: 'aanbieder-noord', code: 'NB01' }),
    rij(3, '2027-03-01', ZUID),
    rij(4, '2027-05-01', { aanbieder: 'aanbieder-noord', code: 'NB02' }),
    rij(5, '2027-05-01', { aanbieder: 'aanbieder-noord', code: 'NB02', ingetrokken: true }),
    rij(6, '2027-04-01', { ...ZUID, laatsteDag: dag('2027-06-30') }),
  ];

  it('GC-263: de laatste vastlegging van een ingangsdag telt, en wat is ingetrokken niet', () => {
    // De volgorde waarin de database ze geeft, maakt niet uit.
    const perioden = periodenUit([...RIJEN].reverse());
    const op = (welke: string) => voorHulpOp(perioden, dag(welke))?.product;
    // 1.
    expect(op('2027-02-28')).toMatchObject({ aanbieder: 'aanbieder-vlietdorp', code: 'VB01' });
    expect(op('2020-01-01')).toMatchObject({ aanbieder: 'aanbieder-vlietdorp', code: 'VB01', van: null });
    // 2.
    expect(op('2027-03-01')).toMatchObject({ aanbieder: 'aanbieder-zuid', code: 'ZB01', laatsteDag: null });
    // 3.
    expect(op('2027-05-01')).toMatchObject({ aanbieder: 'aanbieder-zuid', code: 'ZB01' });
    // 4.
    expect(op('2027-04-01')?.laatsteDag).toBe('2027-06-30');
    expect(isGestopt(op('2027-06-30')?.laatsteDag ?? null, dag('2027-06-30'))).toBe(false);
    expect(isGestopt(op('2027-07-01')?.laatsteDag ?? null, dag('2027-07-01'))).toBe(true);
    // 5.
    const later = voorHulpOp(periodenUit([rij(1, '2027-03-01', {})]), dag('2027-02-28'));
    expect(later?.eersteDag).toBe('2027-03-01');
    expect(isNogNietIngegaan(later?.eersteDag ?? null, dag('2027-02-28'))).toBe(true);
    expect(isNogNietIngegaan(later?.eersteDag ?? null, dag('2027-03-01'))).toBe(false);
  });

  it('de perioden sluiten op elkaar aan, en wat later ingaat staat gepland', () => {
    const perioden = periodenUit(RIJEN);
    expect(perioden.map(({ van, totEnMet }) => [van, totEnMet])).toEqual([
      [null, '2027-02-28'],
      ['2027-03-01', '2027-03-31'],
      ['2027-04-01', null],
    ]);
    expect(geplandNa(perioden, dag('2027-03-01')).map((p) => p.van)).toEqual(['2027-04-01']);
    expect(voorHulpOp([], dag('2027-03-01'))).toBeUndefined();
    expect(isNogNietIngegaan(null, dag('2027-03-01'))).toBe(false);
    expect(isNogNietIngegaan(dag('2027-03-01'), null)).toBe(false);
  });

  it('te kiezen is wat nu geldt, en na een laatste dag wat daarna ingaat', () => {
    const gestopt = rij(1, null, { laatsteDag: dag('2027-02-28') });
    const straks = rij(2, '2027-04-01', { code: 'VB02' });
    const kies = (rijen: Productrij[], op: string) => {
      const gekozen = teKiezenOp(periodenUit(rijen), dag(op));
      return gekozen && [gekozen.product.code, gekozen.eersteDag];
    };
    expect(kies([gestopt, straks], '2027-02-28')).toEqual(['VB01', null]);
    expect(kies([gestopt, straks], '2027-03-01')).toEqual(['VB02', '2027-04-01']);
    expect(kies([gestopt], '2027-03-01')).toEqual(['VB01', null]);
    expect(kies([straks], '2027-03-01')).toEqual(['VB02', '2027-04-01']);
    expect(kies([], '2027-03-01')).toBeUndefined();
  });
});
