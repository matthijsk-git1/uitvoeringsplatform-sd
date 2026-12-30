import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { geldendeVersie, geplandeVersies, hoogsteVersie, parseVerdeelsoort, soortOp } from './verdeelregel.js';
import { regelversie } from './verdeelregel.testhulp.js';

// R-076 Welke verdeelregel op een dag geldt (ADR-0052, aanvulling 2026-12-29). GC-269 staat bij het verdelen, in application/verdeelregel-op-een-dag.test.ts.
const dag = kalenderdatum;
const versies = [
  regelversie(1, 'wijk', null),
  regelversie(2, 'caseload', '2027-03-01'),
  regelversie(3, 'geen', '2027-03-01'),
  regelversie(4, 'caseload', '2027-04-01'),
  regelversie(5, 'geen', '2027-05-01'),
  regelversie(6, 'geen', '2027-05-01', true),
];

describe('welke versie van een verdeelregel geldt (R-076)', () => {
  it('de laatste ingangsdag tot en met die dag, in elke volgorde van de rijen', () => {
    for (const rijen of [versies, [...versies].reverse()]) {
      expect(geldendeVersie(rijen, dag('2020-01-01'))?.versie).toBe(1);
      expect(geldendeVersie(rijen, dag('2027-03-31'))?.versie).toBe(3);
      expect(geldendeVersie(rijen, dag('2027-12-31'))?.versie).toBe(4);
    }
  });

  it('zonder versie, of vóór de eerste ingangsdag, verdeelt een team niet automatisch', () => {
    expect(geldendeVersie([], dag('2027-03-01'))).toBeUndefined();
    expect(soortOp([], dag('2027-03-01'))).toBe('geen');
    const later = [regelversie(1, 'caseload', '2027-03-01')];
    expect(soortOp(later, dag('2027-02-28'))).toBe('geen');
    expect(soortOp(later, dag('2027-03-01'))).toBe('caseload');
  });

  it('gepland is wat er na die dag nog ingaat, zonder wat is ingetrokken', () => {
    expect(geplandeVersies(versies, dag('2027-02-28')).map((v) => v.versie)).toEqual([3, 4]);
    expect(geplandeVersies(versies, dag('2027-03-01')).map((v) => v.versie)).toEqual([4]);
    expect(geplandeVersies(versies, dag('2027-04-01'))).toEqual([]);
  });

  it('na het intrekken kan er op dezelfde dag opnieuw iets ingaan', () => {
    expect(soortOp([...versies, regelversie(7, 'geen', '2027-05-01')], dag('2027-05-01'))).toBe('geen');
  });

  it('de hoogste versie telt ook wat is ingetrokken', () => {
    expect(hoogsteVersie(versies)).toBe(6);
    expect(hoogsteVersie([])).toBe(0);
  });

  it('een onbekende soort is een fout, geen stille keuze', () => {
    expect(parseVerdeelsoort('geen')).toBe('geen');
    expect(() => parseVerdeelsoort('willekeurig')).toThrow('willekeurig');
  });
});
