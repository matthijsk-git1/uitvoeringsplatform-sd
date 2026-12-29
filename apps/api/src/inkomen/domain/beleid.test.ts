import { describe, expect, it } from 'vitest';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Beleid,
  type Beleidswens,
  beleidOp,
  beleidsfout,
  beleidsgevolgen,
  beleidsperioden,
  beleidsrijen,
  laatsteBeleidsnummer,
} from './beleid.js';
import { type Parameternaam, type Parameterrij, parameterVoor } from './parameters.js';

// R-080 van wmo-melding: het beleid voor bijzondere bijstand wijzigt als één geheel (GC-281, GC-282). Synthetisch.
const dag = (waarde: string): Kalenderdatum => kalenderdatum(waarde);
const VANDAAG = dag('2027-02-15');
const BRON = 'Beleidsregels Heuvelstad 2027 (synthetisch)';
const BELEID: Beleid = {
  vrijgesteldPercentage: 10_000,
  draagkrachtpercentage: 3500,
  draagkrachtperiode: 12,
  drempelbedragToepassen: true,
  eigenDrempelbedrag: null,
  aanvraagtermijn: 3,
};
const wens = (anders: Partial<Beleidswens> = {}): Beleidswens => ({
  ...BELEID,
  bron: BRON,
  ingangsdag: dag('2027-03-01'),
  laatsteDag: dag('2027-12-31'),
  ...anders,
});
const metNummers = (rijen: ReturnType<typeof beleidsrijen>, vanaf = 1): Parameterrij[] =>
  rijen.map((r, i) => ({ ...r, id: String(vanaf + i), geregistreerdOp: new Date(Date.UTC(2026, 11, vanaf, 0, 0, i)) }));
const DREMPEL: Parameterrij = {
  id: '1',
  naam: 'drempelbedrag',
  waarde: 18_100,
  vervalt: false,
  geldtVan: dag('2027-01-01'),
  geldtTotEnMet: dag('2027-06-30'),
  bron: 'B-076',
  geregistreerdOp: new Date(Date.UTC(2026, 11, 1)),
};
const STAAND = [DREMPEL, ...metNummers(beleidsrijen(wens({ ingangsdag: dag('2027-01-01') })), 2)];
/** Wat er staat als deze wens is goedgekeurd. */
const na = (w: Beleidswens, staand: readonly Parameterrij[] = STAAND) => [
  ...staand,
  ...metNummers(beleidsrijen(w), 20),
];

describe('het beleid als één geheel (R-080)', () => {
  it('GC-281: het hele beleid, vanaf de eerste dag van een maand, met wat er daarna geldt', () => {
    expect(beleidOp(STAAND, dag('2027-12-31'))).toEqual({ ...BELEID, bronnen: [BRON] });

    const tijdelijk = wens({ draagkrachtpercentage: 2500, laatsteDag: dag('2027-08-31') });
    expect(beleidsfout(STAAND, tijdelijk, VANDAAG)).toBeNull();
    expect(beleidOp(na(tijdelijk), dag('2027-03-01'))?.draagkrachtpercentage).toBe(2500);
    expect(beleidOp(na(tijdelijk), dag('2027-09-01'))?.draagkrachtpercentage).toBe(3500);
    expect(beleidsgevolgen(STAAND, tijdelijk)).toEqual({
      nu: { ...BELEID, bronnen: [BRON] },
      daarna: { vanaf: '2027-09-01', beleid: { ...BELEID, bronnen: [BRON] } },
    });

    expect(beleidsfout(STAAND, wens({ draagkrachtpercentage: 2500, ingangsdag: dag('2027-02-01') }), VANDAAG)).toBe(
      'dag in het verleden',
    );

    expect(beleidsfout(STAAND, wens({ eigenDrempelbedrag: 18_101 }), VANDAAG)).toBe('eigen drempelbedrag te hoog');
    expect(beleidsfout(STAAND, wens({ eigenDrempelbedrag: 18_100 }), VANDAAG)).toBeNull();

    expect(beleidsfout(STAAND, wens({ laatsteDag: dag('2027-12-31') }), VANDAAG)).toBe('niets veranderd');

    const zonderTermijn = na(wens({ aanvraagtermijn: null }));
    expect(parameterVoor(zonderTermijn, 'aanvraagtermijn', dag('2027-02-28'))?.waarde).toBe(3);
    expect(parameterVoor(zonderTermijn, 'aanvraagtermijn', dag('2027-03-01'))).toBeNull();
    // Het landelijke bedrag geldt tot en met 2027-06-30; daarna is er nog niets om mee te vergelijken.
    expect(
      beleidsfout(STAAND, wens({ eigenDrempelbedrag: 18_101, ingangsdag: dag('2027-07-01') }), VANDAAG),
    ).toBeNull();
  });

  it('vandaag mag, als het de eerste dag van de maand is', () => {
    const w = wens({ draagkrachtperiode: 6 });
    expect(beleidsfout(STAAND, w, dag('2027-03-01'))).toBeNull();
    expect(beleidsfout(STAAND, w, dag('2027-03-02'))).toBe('dag in het verleden');
  });

  it.each([
    ['het begin is geen eerste dag', { ingangsdag: dag('2027-03-02') }],
    ['het einde is geen laatste dag', { laatsteDag: dag('2027-12-30') }],
    ['het einde ligt vóór het begin', { laatsteDag: dag('2027-02-28') }],
    ['langer dan vijf jaar', { laatsteDag: dag('2032-03-31') }],
  ] as const)('periode ongeldig: %s', (_wat, anders) => {
    expect(beleidsfout(STAAND, wens({ draagkrachtperiode: 6, ...anders }), VANDAAG)).toBe('periode ongeldig');
  });

  it('vijf jaar mag precies, ook met een schrikkeldag aan het eind', () => {
    expect(beleidsfout(STAAND, wens({ laatsteDag: dag('2032-02-29') }), VANDAAG)).toBeNull();
  });

  it.each([
    ['meer dan alles als draagkracht', { draagkrachtpercentage: 10_001 }],
    ['een negatief percentage', { vrijgesteldPercentage: -1 }],
    ['een half percent van een percent', { draagkrachtpercentage: 0.5 }],
    ['een periode van nul maanden', { draagkrachtperiode: 0 }],
    ['een termijn van nul maanden', { aanvraagtermijn: 0 }],
    ['een eigen drempelbedrag zonder drempel', { drempelbedragToepassen: false, eigenDrempelbedrag: 5000 }],
  ] as const)('beleid ongeldig: %s', (_wat, anders) => {
    expect(beleidsfout(STAAND, wens(anders), VANDAAG)).toBe('beleid ongeldig');
  });

  it('de bron is 1 tot 500 tekens, en een andere bron is een wijziging', () => {
    expect(beleidsfout(STAAND, wens({ bron: '  ' }), VANDAAG)).toBe('bron ongeldig');
    expect(beleidsfout(STAAND, wens({ bron: 'x'.repeat(501) }), VANDAAG)).toBe('bron ongeldig');
    expect(beleidsfout(STAAND, wens({ bron: 'Collegebesluit 7 (synthetisch)' }), VANDAAG)).toBeNull();
  });

  it('niets erna: na de laatste dag rekent het systeem niet', () => {
    const later = wens({ ingangsdag: dag('2028-01-01'), laatsteDag: dag('2028-12-31') });
    expect(beleidsgevolgen(STAAND, later)).toEqual({ nu: null, daarna: { vanaf: '2029-01-01', beleid: null } });
  });

  it('een eigen drempelbedrag vervalt met een nieuw beleid zonder', () => {
    const met = na(wens({ eigenDrempelbedrag: 5000 }));
    expect(beleidOp(met, dag('2027-03-01'))?.eigenDrempelbedrag).toBe(5000);
    const zonder = [...met, ...metNummers(beleidsrijen(wens({ ingangsdag: dag('2027-05-01') })), 30)];
    expect(beleidOp(zonder, dag('2027-04-30'))?.eigenDrempelbedrag).toBe(5000);
    expect(beleidOp(zonder, dag('2027-05-01'))?.eigenDrempelbedrag).toBeNull();
  });
});

describe('de perioden vanaf vandaag (R-080)', () => {
  it('per periode het geldende beleid, en daarna niets meer', () => {
    const rijen = na(wens({ draagkrachtpercentage: 2500, laatsteDag: dag('2027-08-31') }));
    expect(
      beleidsperioden(rijen, VANDAAG).map((p) => [p.vanaf, p.totEnMet, p.beleid?.draagkrachtpercentage ?? null]),
    ).toEqual([
      ['2027-02-01', '2027-02-28', 3500],
      ['2027-03-01', '2027-08-31', 2500],
      ['2027-09-01', '2027-12-31', 3500],
    ]);
  });

  it('zonder beleid is er geen periode, en een gat staat erin', () => {
    expect(beleidsperioden([DREMPEL], VANDAAG)).toEqual([]);
    const metGat = na(wens({ ingangsdag: dag('2028-02-01'), laatsteDag: dag('2028-12-31') }));
    expect(beleidsperioden(metGat, VANDAAG).map((p) => [p.vanaf, p.totEnMet, p.beleid === null])).toEqual([
      ['2027-02-01', '2027-12-31', false],
      ['2028-01-01', '2028-01-31', true],
      ['2028-02-01', '2028-12-31', false],
    ]);
  });

  it('een rij die niet op een maandgrens begint, telt vanaf de eerste dag van de maand erna', () => {
    const halverwege = STAAND.map((r) => ({ ...r, geldtVan: dag('2027-02-10') }));
    expect(beleidsperioden(halverwege, VANDAAG)[0]).toMatchObject({ vanaf: '2027-03-01', totEnMet: '2027-12-31' });
  });

  it('het nummer van de laatste rij van het beleid, zonder de landelijke bedragen', () => {
    expect(laatsteBeleidsnummer([])).toBe(0);
    expect(laatsteBeleidsnummer([DREMPEL])).toBe(0);
    expect(laatsteBeleidsnummer([...STAAND, { ...DREMPEL, id: '99' }])).toBe(7);
  });

  it('ontbreekt er één verplichte waarde, dan is er geen beleid', () => {
    const naam: Parameternaam = 'draagkrachtperiode';
    expect(
      beleidOp(
        STAAND.filter((r) => r.naam !== naam),
        VANDAAG,
      ),
    ).toBeNull();
  });
});
