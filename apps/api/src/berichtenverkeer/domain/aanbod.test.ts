import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { isGestopt, isTeKiezen, vroegsteLaatsteDag } from './aanbod.js';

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
