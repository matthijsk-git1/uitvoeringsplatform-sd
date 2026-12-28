import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { isGestopt, isOpHuidigAanbod, isTeKiezen, isZelfdeAanbod, vroegsteLaatsteDag } from './aanbod.js';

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
  });

  it('wie geen aanbod zag terwijl er een is, of andersom, zag iets anders', () => {
    expect(isZelfdeAanbod(null, null)).toBe(true);
    expect(isZelfdeAanbod(null, TOEN)).toBe(false);
    expect(isZelfdeAanbod(TOEN, null)).toBe(false);
  });
});
