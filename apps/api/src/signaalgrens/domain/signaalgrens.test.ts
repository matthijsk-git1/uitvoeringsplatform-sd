import { describe, expect, it } from 'vitest';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  dringendheid,
  geplandeGrenzen,
  grensOp,
  KADERS,
  laatsteNummer,
  parseTermijn,
  type Signaalgrensrij,
  TERMIJNEN,
  type Termijn,
} from './signaalgrens.js';

// R-077: vanaf hoeveel dagen een termijn op `let op` staat, en wat er op een dag geldt.

const dag = kalenderdatum;
const rij = (
  volgnummer: number,
  geldtVan: string,
  dagen: number | null,
  termijn: Termijn = 'wmo-onderzoek',
): Signaalgrensrij => ({ volgnummer, termijn, geldtVan: dag(geldtVan), dagen });
const RIJEN = [
  rij(1, '2027-03-01', 21),
  rij(2, '2027-03-01', 10),
  rij(3, '2027-04-01', 20),
  rij(4, '2027-05-01', 28),
  rij(5, '2027-05-01', null),
];
const op = (wanneer: Kalenderdatum, rijen = RIJEN) => grensOp(rijen, 'wmo-onderzoek', wanneer);

describe('de signaalgrens van een dag (R-077)', () => {
  it('GC-272: de laatste vastlegging van een ingangsdag telt, en zonder instelling geldt het vaste aantal', () => {
    expect(op(dag('2027-02-28'))).toBe(14);
    const maart = op(dag('2027-03-01'));
    expect(maart).toBe(10);
    expect([11, 10, 1, 0, -1].map((over) => dringendheid(over, maart))).toEqual([
      'ruim',
      'let op',
      'let op',
      'vandaag',
      'verstreken',
    ]);
    expect(op(dag('2027-04-01'))).toBe(20);
    expect(op(dag('2027-05-01'))).toBe(20);
    expect(TERMIJNEN.map((t) => grensOp(RIJEN, t, dag('2027-04-01')))).toEqual([20, 5, 14, 14]);
  });

  it('de volgorde waarin de rijen binnenkomen, maakt niet uit', () => {
    const andersom = [...RIJEN].reverse();
    expect(['2027-03-01', '2027-04-01', '2027-05-01'].map((d) => op(dag(d), andersom))).toEqual([10, 20, 20]);
  });

  it('gepland is wat na die dag nog ingaat; na het intrekken kan er voor dezelfde dag iets nieuws komen', () => {
    const vanaf = dag('2027-03-01');
    expect(geplandeGrenzen(RIJEN, 'wmo-onderzoek', vanaf)).toEqual([{ ingangsdag: '2027-04-01', dagen: 20 }]);
    const opnieuw = [...RIJEN, rij(6, '2027-05-01', 7)];
    expect(geplandeGrenzen(opnieuw, 'wmo-onderzoek', vanaf).map((g) => g.dagen)).toEqual([20, 7]);
    expect(geplandeGrenzen(opnieuw, 'jeugd-beslissen', vanaf)).toEqual([]);
  });

  it('het laatste nummer telt per termijn, ook dat van een intrekking', () => {
    const rijen = [...RIJEN, rij(9, '2027-06-01', 9, 'wmo-beslissen')];
    expect(TERMIJNEN.map((t) => laatsteNummer(rijen, t))).toEqual([5, 9, 0, 0]);
  });

  it('het vaste aantal ligt binnen de laagste en de hoogste, en de laagste laat het signaal altijd aan', () => {
    for (const { standaard, laagste, hoogste } of Object.values(KADERS)) {
      expect(laagste).toBeGreaterThan(0);
      expect(standaard).toBeGreaterThanOrEqual(laagste);
      expect(standaard).toBeLessThanOrEqual(hoogste);
    }
  });

  it('een onbekende termijn is een fout, en geen stil vast aantal', () => {
    expect(parseTermijn('jeugd-beslissen')).toBe('jeugd-beslissen');
    expect(() => parseTermijn('jeugd-onderzoek')).toThrow('Onbekende termijn: "jeugd-onderzoek"');
  });
});
