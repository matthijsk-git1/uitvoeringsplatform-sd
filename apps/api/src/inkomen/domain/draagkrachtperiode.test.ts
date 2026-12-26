import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { centen } from './centen.js';
import { lopendePeriode, nieuwePeriode, nogOver } from './draagkrachtperiode.js';

describe('nieuwePeriode (R-065)', () => {
  it.each([
    ['2027-02-08', 12, '2027-02-01', '2028-01-31'],
    ['2027-01-31', 12, '2027-01-01', '2027-12-31'],
    ['2027-12-01', 1, '2027-12-01', '2027-12-31'],
    ['2027-08-15', 6, '2027-08-01', '2028-01-31'],
    ['2027-03-10', 12, '2027-03-01', '2028-02-29'],
  ])('%s met %i maanden: %s tot en met %s', (dag, maanden, begin, einde) => {
    expect(nieuwePeriode(kalenderdatum(dag), maanden)).toEqual({ begin, einde });
  });
});

describe('lopendePeriode (R-065)', () => {
  const periode = nieuwePeriode(kalenderdatum('2027-02-08'), 12);

  it.each([
    ['2027-01-31', null],
    ['2027-02-01', periode],
    ['2027-06-14', periode],
    ['2028-01-31', periode],
    ['2028-02-01', null],
  ])('op %s', (dag, verwacht) => {
    expect(lopendePeriode([periode], kalenderdatum(dag))).toBe(verwacht);
  });
});

describe('nogOver (R-065)', () => {
  it('telt al het verbruik samen, en gaat niet onder nul', () => {
    expect(nogOver(centen(37_404), [])).toBe(37_404);
    expect(nogOver(centen(37_404), [centen(10_500), centen(5_000)])).toBe(21_904);
    expect(nogOver(centen(100), [centen(80), centen(80)])).toBe(0);
  });
});
