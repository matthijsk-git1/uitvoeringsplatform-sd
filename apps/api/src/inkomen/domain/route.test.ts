import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Aanvrager, buitenDeRoute, buitenDeRouteNu, type Leefvorm, LEEFVORMEN } from './route.js';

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

describe('een aanvraag met een partner (R-062 en R-098)', () => {
  const FEBRUARI = kalenderdatum('2027-02-08');
  const met = (partner: Aanvrager['partner'], anders: Partial<Aanvrager> = {}) =>
    buitenDeRoute(
      { leefvorm: 'met partner', geboortedatum: kalenderdatum('1992-06-15'), partner, ...anders },
      FEBRUARI,
    );
  const geboren = (dag: string | null) => ({ geboortedatum: dag === null ? null : kalenderdatum(dag) });

  it('een stel past als de partner bij de aanvraag staat en beiden van de leeftijd zijn', () => {
    expect(met(geboren('1990-03-04'))).toEqual([]);
    expect(met(undefined)).toEqual(['niet alleenstaand']);
  });

  it.each([
    ['de partner is nog geen 21', geboren('2006-02-09'), 'partner jonger dan 21'],
    ['de partner heeft de pensioenleeftijd', geboren('1960-02-08'), 'partner pensioenleeftijd'],
    ['de BRP heeft geen geboortedatum van de partner', geboren(null), 'leeftijd partner niet te bepalen'],
    ['de rechtszaak gaat over de partner', 'zaak tussen partners', 'zaak tussen partners'],
    ['de inwoner wil eerst een medewerker spreken', 'eerst een gesprek', 'eerst een gesprek'],
  ] as const)('%s: een medewerker behandelt de aanvraag', (_, partner, verwacht) => {
    expect(met(partner)).toEqual([verwacht]);
  });

  it('een lopende draagkrachtperiode alleen of met een ander is ook een reden', () => {
    expect(met(geboren('1990-03-04'), { andereDraagkrachtperiode: true })).toEqual(['andere draagkrachtperiode']);
  });

  const nu = (
    bij: Parameters<typeof buitenDeRouteNu>[0],
    leefvorm: Leefvorm | null,
    toestemming?: 'ja' | 'nee' | null,
  ) => buitenDeRouteNu(bij, leefvorm, toestemming === undefined ? null : { toestemming });

  it('zolang de partner niet antwoordde, past de aanvraag; stemt die niet in, dan niet', () => {
    expect(nu([], 'met partner', null)).toEqual([]);
    expect(nu([], 'met partner', 'ja')).toEqual([]);
    expect(nu([], 'met partner', 'nee')).toEqual(['partner stemt niet in']);
    expect(nu([], null, 'nee')).toEqual(['partner stemt niet in']);
  });

  it('blijkt iemand met een partner bij de aanvraag anders te wonen, dan past ze niet', () => {
    expect(nu([], 'alleen', 'ja')).toEqual(['leefvorm past niet bij partner']);
    expect(nu([], 'met kind', 'ja')).toEqual(['leefvorm past niet bij partner']);
  });

  it('zonder partner bij de aanvraag telt de leefvorm van nu', () => {
    expect(nu(['zaak tussen partners', 'jonger dan 21'], 'met partner')).toEqual([
      'zaak tussen partners',
      'jonger dan 21',
    ]);
    expect(nu(['eerst een gesprek'], 'alleen')).toEqual([]);
    expect(nu(['eerst een gesprek'], 'met anderen')).toEqual(['niet alleenstaand']);
    expect(nu(['niet alleenstaand'], 'alleen')).toEqual([]);
    expect(nu([], 'met partner')).toEqual(['niet alleenstaand']);
  });
});
