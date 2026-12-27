import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { isAfwezigOp, isNietVoorbij, type Periode, toetsEinddatum, toetsPeriode } from './afwezigheid.js';

const dag = kalenderdatum;
const periode = (van: string, totEnMet: string | null): Periode => ({
  van: dag(van),
  totEnMet: totEnMet === null ? null : dag(totEnMet),
});
const VANDAAG = dag('2026-11-16');

describe('afwezig op een dag (R-009)', () => {
  it.each([
    ['de dag ervoor', '2026-11-15', false],
    ['de eerste dag', '2026-11-16', true],
    ['de laatste dag', '2026-11-20', true],
    ['de dag erna', '2026-11-21', false],
  ])('van 16 tot en met 20 november: %s', (_naam, op, afwezig) => {
    expect(isAfwezigOp(periode('2026-11-16', '2026-11-20'), dag(op))).toBe(afwezig);
  });

  it('zonder einddatum telt elke dag vanaf het begin', () => {
    const open = periode('2026-11-16', null);

    expect(isAfwezigOp(open, dag('2026-11-15'))).toBe(false);
    expect(isAfwezigOp(open, dag('2030-01-01'))).toBe(true);
  });

  it('voorbij is een periode pas na de laatste dag', () => {
    expect(isNietVoorbij(periode('2026-11-09', '2026-11-16'), VANDAAG)).toBe(true);
    expect(isNietVoorbij(periode('2026-11-09', '2026-11-15'), VANDAAG)).toBe(false);
    expect(isNietVoorbij(periode('2026-12-01', null), VANDAAG)).toBe(true);
  });
});

describe('een nieuwe periode (AUD-069)', () => {
  const toets = (van: string | undefined, totEnMet?: string | null, andere: Periode[] = []) =>
    toetsPeriode({ van, totEnMet }, andere, VANDAAG);

  it.each([
    ['met een einddatum', '2026-11-16', ' 2026-11-20 ', '2026-11-20'],
    ['van een dag', '2026-11-16', '2026-11-16', '2026-11-16'],
    ['zonder einddatum', '2026-11-16', null, null],
    ['met een lege einddatum', '2026-11-16', '', null],
    ['die al begon', '2026-11-02', '2026-11-16', '2026-11-16'],
    ['in de toekomst', '2027-02-01', undefined, null],
  ])('%s mag', (_naam, van, totEnMet, einde) => {
    expect(toets(van, totEnMet)).toEqual({ geldig: true, periode: { van, totEnMet: einde } });
  });

  it.each([
    ['geen begin', undefined, null, 'begindatum klopt niet'],
    ['een begin dat niet bestaat', '2026-02-30', null, 'begindatum klopt niet'],
    ['een einde dat niet bestaat', '2026-11-16', '2026-11-31', 'einddatum klopt niet'],
    ['een einde voor het begin', '2026-11-16', '2026-11-15', 'einddatum voor begindatum'],
    ['een periode die al voorbij is', '2026-11-02', '2026-11-15', 'einddatum is al voorbij'],
  ])('%s: niet', (_naam, van, totEnMet, fout) => {
    expect(toets(van, totEnMet)).toEqual({ geldig: false, fout });
  });

  it.each([
    [
      'het einde op de eerste dag van een andere',
      '2026-11-16',
      '2026-11-20',
      periode('2026-11-20', '2026-11-27'),
      false,
    ],
    ['het einde op de dag voor een andere', '2026-11-16', '2026-11-19', periode('2026-11-20', '2026-11-27'), true],
    ['het begin op de dag na een andere', '2026-11-28', null, periode('2026-11-20', '2026-11-27'), true],
    ['zonder einde, voor een andere', '2026-11-16', null, periode('2026-11-20', '2026-11-27'), false],
    ['na een begin zonder einde', '2026-11-30', '2026-12-04', periode('2026-11-20', null), false],
    ['voor een begin zonder einde', '2026-11-16', '2026-11-19', periode('2026-11-20', null), true],
    ['om een andere heen', '2026-11-16', '2026-12-31', periode('2026-11-20', '2026-11-27'), false],
  ])('%s', (_naam, van, totEnMet, andere, mag) => {
    expect(toets(van, totEnMet, [andere])).toEqual(
      mag
        ? { geldig: true, periode: { van, totEnMet } }
        : { geldig: false, fout: 'valt samen met een andere afwezigheid' },
    );
  });
});

describe('een andere einddatum', () => {
  it('eerder dan vandaag mag: zo is iemand er vandaag weer', () => {
    expect(toetsEinddatum(dag('2026-11-02'), '2026-11-15', [])).toEqual({
      geldig: true,
      periode: { van: '2026-11-02', totEnMet: '2026-11-15' },
    });
  });

  it('leeg mag, voor het begin of over een andere periode heen niet', () => {
    const andere = [periode('2026-12-01', null)];

    expect(toetsEinddatum(dag('2026-11-02'), null, [])).toMatchObject({ geldig: true, periode: { totEnMet: null } });
    expect(toetsEinddatum(dag('2026-11-02'), '2026-11-01', [])).toMatchObject({ fout: 'einddatum voor begindatum' });
    expect(toetsEinddatum(dag('2026-11-02'), 'morgen', [])).toMatchObject({ fout: 'einddatum klopt niet' });
    expect(toetsEinddatum(dag('2026-11-02'), null, andere)).toMatchObject({
      fout: 'valt samen met een andere afwezigheid',
    });
  });
});
