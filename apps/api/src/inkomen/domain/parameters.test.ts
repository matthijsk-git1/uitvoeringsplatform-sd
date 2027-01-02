import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  eersteDagVanDeMaand,
  geldendeEnKomendeParameters,
  kiesParameters,
  normIn,
  PARAMETERNAMEN,
  parameterfout,
  type Parameterrij,
} from './parameters.js';
import { rij, VLIETDORP } from './parameters.testhulp.js';

const FEBRUARI = kalenderdatum('2027-02-08');

describe('kiesParameters (R-065, ADR-0048)', () => {
  it('geeft per naam de rij die geldt op de eerste dag van de maand van aanvraag', () => {
    const keuze = kiesParameters(VLIETDORP, FEBRUARI);

    expect(keuze).toMatchObject({
      soort: 'compleet',
      dag: '2027-02-01',
      parameters: { 'norm alleenstaande': { waarde: 144_805 }, 'eigen drempelbedrag': null },
    });
  });

  it('een rij in een berekening heeft precies de velden die de API laat zien, zonder `vervalt`', () => {
    const keuze = kiesParameters(VLIETDORP, FEBRUARI);
    const velden = keuze.soort === 'compleet' ? Object.keys(normIn(keuze.parameters)) : [];
    expect(velden).toEqual(['id', 'naam', 'waarde', 'geldtVan', 'geldtTotEnMet', 'bron', 'geregistreerdOp']);
  });

  it('een bedrag dat halverwege de maand ingaat, telt pas voor de maand erna', () => {
    const rijen = [
      ...VLIETDORP.filter((r) => r.naam !== 'norm alleenstaande'),
      rij('norm alleenstaande', 144_805, { id: 'oud', geldtTotEnMet: kalenderdatum('2027-02-14') }),
      rij('norm alleenstaande', 150_000, { id: 'nieuw', geldtVan: kalenderdatum('2027-02-15') }),
    ];

    expect(kiesParameters(rijen, kalenderdatum('2027-02-20'))).toMatchObject({
      parameters: { 'norm alleenstaande': { id: 'oud' } },
    });
    expect(kiesParameters(rijen, kalenderdatum('2027-03-01'))).toMatchObject({
      parameters: { 'norm alleenstaande': { id: 'nieuw' } },
    });
  });

  it('V-I19: zonder norm voor juli geen keuze, en juni blijft te berekenen', () => {
    const rijen = [
      ...VLIETDORP.filter((r) => r.naam === 'norm alleenstaande'),
      ...VLIETDORP.filter((r) => r.naam !== 'norm alleenstaande').map((r) => ({
        ...r,
        geldtTotEnMet: kalenderdatum('2027-12-31'),
      })),
    ];

    expect(kiesParameters(rijen, kalenderdatum('2027-07-05'))).toEqual({
      soort: 'ontbreekt',
      dag: '2027-07-01',
      namen: ['norm alleenstaande'],
    });
    expect(kiesParameters(rijen, kalenderdatum('2027-06-30')).soort).toBe('compleet');

    const nieuweNorm = rij('norm alleenstaande', 144_805, {
      id: 'juli',
      geldtVan: kalenderdatum('2027-07-01'),
      geldtTotEnMet: kalenderdatum('2027-12-31'),
    });
    expect(kiesParameters([...rijen, nieuweNorm], kalenderdatum('2027-07-05')).soort).toBe('compleet');
  });

  it('noemt alles wat ontbreekt, en niet wat mag ontbreken', () => {
    expect(kiesParameters([], FEBRUARI)).toMatchObject({
      soort: 'ontbreekt',
      namen: PARAMETERNAMEN.filter(
        (naam) => naam !== 'eigen drempelbedrag' && naam !== 'aanvraagtermijn' && !naam.endsWith('gehuwden'),
      ),
    });
  });

  it('de aanvraagtermijn hoort niet bij een berekening (R-064)', () => {
    const keuze = kiesParameters([...VLIETDORP, rij('aanvraagtermijn', 3)], FEBRUARI);
    expect(keuze.soort === 'compleet' && Object.keys(keuze.parameters)).not.toContain('aanvraagtermijn');
  });

  it('van een correctie telt de laatst geregistreerde rij, in welke volgorde de rijen ook komen', () => {
    const correctie = rij('norm alleenstaande', 145_005, {
      id: 'correctie',
      geregistreerdOp: new Date('2027-08-01T09:00:00Z'),
    });

    for (const rijen of [
      [...VLIETDORP, correctie],
      [correctie, ...VLIETDORP],
    ]) {
      expect(kiesParameters(rijen, FEBRUARI)).toMatchObject({
        parameters: { 'norm alleenstaande': { id: 'correctie' } },
      });
    }
  });

  it('twee rijen met hetzelfde tijdstip van registratie: een fout, geen gok', () => {
    expect(() => kiesParameters([...VLIETDORP, rij('norm alleenstaande', 1, { id: 'dubbel' })], FEBRUARI)).toThrow(
      'hetzelfde tijdstip',
    );
  });

  it('een eigen drempelbedrag boven het landelijke houdt het rekenen tegen, precies gelijk niet', () => {
    expect(kiesParameters([...VLIETDORP, rij('eigen drempelbedrag', 18_101)], FEBRUARI)).toEqual({
      soort: 'eigen drempelbedrag te hoog',
      dag: '2027-02-01',
    });
    expect(kiesParameters([...VLIETDORP, rij('eigen drempelbedrag', 18_100)], FEBRUARI).soort).toBe('compleet');
  });

  it('een onmogelijke waarde uit de opslag is een fout', () => {
    const rijen = [...VLIETDORP.filter((r) => r.naam !== 'draagkrachtperiode'), rij('draagkrachtperiode', 0)];
    expect(() => kiesParameters(rijen, FEBRUARI)).toThrow('draagkrachtperiode ligt tussen 1 en 60');
  });
});

describe('geldendeEnKomendeParameters (R-050 van wmo-melding)', () => {
  const op = (van: string, tot: string, waarde: number, geregistreerd = '2026-12-01') =>
    rij('norm alleenstaande', waarde, {
      id: `${van}/${waarde}`,
      geldtVan: kalenderdatum(van),
      geldtTotEnMet: kalenderdatum(tot),
      geregistreerdOp: new Date(geregistreerd),
    });
  const VOORBIJ = op('2026-07-01', '2026-12-31', 1);
  const NU = op('2027-01-01', '2027-06-30', 2);
  const STRAKS = op('2027-07-01', '2027-12-31', 3);
  const waarden = (rijen: readonly Parameterrij[], dag: string) =>
    geldendeEnKomendeParameters(rijen, kalenderdatum(dag)).map((r) => r.waarde);

  it('wat nu geldt en wat nog komt, niet wat voorbij is; per naam op volgorde van begin', () => {
    expect(waarden([STRAKS, VOORBIJ, NU], '2027-02-15')).toEqual([2, 3]);
    expect(waarden([STRAKS, VOORBIJ, NU], '2027-07-01')).toEqual([3]);
    expect(waarden([STRAKS], '2027-02-15')).toEqual([3]);
    expect(waarden([], '2027-02-15')).toEqual([]);
    const namen = geldendeEnKomendeParameters(VLIETDORP, FEBRUARI).map((r) => r.naam);
    expect(namen).toEqual(PARAMETERNAMEN.filter((n) => VLIETDORP.some((r) => r.naam === n)));
  });

  it('een correctie vervangt de rij; geldt ze maar een deel, dan staan ze er allebei', () => {
    expect(waarden([NU, op('2027-01-01', '2027-06-30', 4, '2027-01-10')], '2027-02-15')).toEqual([4]);
    expect(waarden([NU, op('2027-04-01', '2027-06-30', 5, '2027-01-10')], '2027-02-15')).toEqual([2, 5]);
    expect(waarden([NU, op('2027-01-01', '2027-03-31', 6, '2027-01-10')], '2027-02-15')).toEqual([6, 2]);
  });
});

describe('parameterfout', () => {
  it.each([
    ['norm alleenstaande', 1448.05, 'geheel getal'],
    ['norm alleenstaande', -1, 'tussen'],
    ['draagkrachtpercentage', 10_001, 'tussen 0 en 10000'],
    ['drempelbedrag toepassen', 2, 'tussen 0 en 1'],
  ] as const)('%s = %s', (naam, waarde, fout) => {
    expect(parameterfout(naam, waarde)).toContain(fout);
  });

  it('vrijgesteld kan boven de 100% liggen', () => {
    expect(parameterfout('vrijgesteld percentage', 12_000)).toBeNull();
  });
});

describe('eersteDagVanDeMaand', () => {
  it.each([
    ['2027-02-08', '2027-02-01'],
    ['2027-12-31', '2027-12-01'],
    ['2028-02-29', '2028-02-01'],
  ])('%s geeft %s', (dag, eerste) => {
    expect(eersteDagVanDeMaand(kalenderdatum(dag))).toBe(eerste);
  });
});
