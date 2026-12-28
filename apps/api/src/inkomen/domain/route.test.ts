import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { buitenDeRoute, type Leefvorm, LEEFVORMEN } from './route.js';

// R-062 (docs/context/inkomen/regels.md). Alle geboortedatums zijn verzonnen.
const reden = (geboortedatum: string | null, dag: string, leefvorm: Leefvorm = 'alleen') =>
  buitenDeRoute(
    { leefvorm, geboortedatum: geboortedatum === null ? null : kalenderdatum(geboortedatum) },
    kalenderdatum(dag),
  );

describe('wie past in de route (R-062)', () => {
  it('V-I1: Nora woont alleen en is 34', () => {
    expect(reden('1992-06-15', '2027-02-08')).toEqual([]);
  });

  it('V-I16: wie samenwoont, valt buiten de route', () => {
    expect(reden('1992-06-15', '2027-02-08', 'met partner')).toEqual(['niet alleenstaand']);
  });

  it('alleen wie alleen woont, past', () => {
    expect(LEEFVORMEN.filter((l) => reden('1992-06-15', '2027-02-08', l).length === 0)).toEqual(['alleen']);
  });

  it.each([
    ['de dag vóór de 21e verjaardag', '2006-02-09', '2027-02-08', ['jonger dan 21']],
    ['op de 21e verjaardag', '2006-02-08', '2027-02-08', []],
    ['de dag vóór 67 jaar, in 2027', '1960-02-09', '2027-02-08', []],
    ['67 jaar, in 2027', '1960-02-08', '2027-02-08', ['pensioenleeftijd']],
    ['de dag vóór 67 jaar, in 2026', '1959-12-29', '2026-12-28', []],
    ['67 jaar, in 2026', '1959-12-28', '2026-12-28', ['pensioenleeftijd']],
    ['67 jaar en twee maanden, in 2028', '1961-01-01', '2028-03-31', []],
    ['67 jaar en drie maanden, in 2028', '1961-01-01', '2028-04-01', ['pensioenleeftijd']],
    ['geen geboortedatum in de BRP', null, '2027-02-08', ['leeftijd niet te bepalen']],
    ['een jaar zonder bekende pensioenleeftijd', '1992-06-15', '2029-02-08', ['leeftijd niet te bepalen']],
  ])('%s', (_, geboortedatum, dag, verwacht) => {
    expect(reden(geboortedatum, dag)).toEqual(verwacht);
  });

  it('geeft alle redenen tegelijk', () => {
    expect(reden('2008-01-01', '2027-02-08', 'met anderen')).toEqual(['niet alleenstaand', 'jonger dan 21']);
  });
});
