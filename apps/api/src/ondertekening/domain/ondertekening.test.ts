import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { GEEN_ONDERTEKENING, geldendOp, geplandNa, type Ondertekeningsrij } from './ondertekening.js';

// R-074: welke ondertekening er op een dag geldt (ADR-0052). Synthetische functies.

const rij = (volgnummer: number, geldtVan: string, functie: string | null): Ondertekeningsrij => ({
  volgnummer,
  geldtVan: kalenderdatum(geldtVan),
  functie,
  mandaatbesluit: functie === null ? null : `Mandaatbesluit ${volgnummer}`,
  ingetrokken: functie === null,
});
const RIJEN = [
  rij(1, '2027-01-04', 'teammanager Wmo'),
  rij(2, '2027-03-01', 'afdelingsmanager Zorg'),
  rij(3, '2027-03-01', 'programmamanager Zorg'),
  rij(4, '2027-04-01', 'directeur Sociaal domein'),
  rij(5, '2027-04-01', null),
];
const op = (dag: string, rijen = RIJEN) => geldendOp(rijen, kalenderdatum(dag)).functie;

describe('de geldende ondertekening (R-074)', () => {
  it('GC-257: de laatste vastlegging van een ingangsdag telt, en wat is ingetrokken gaat niet in', () => {
    expect(geldendOp(RIJEN, kalenderdatum('2027-01-03'))).toEqual(GEEN_ONDERTEKENING);
    expect([op('2027-02-15'), op('2027-02-28')]).toEqual(['teammanager Wmo', 'teammanager Wmo']);
    expect([op('2027-03-01'), op('2027-04-01')]).toEqual(['programmamanager Zorg', 'programmamanager Zorg']);
    expect(geplandNa(RIJEN, kalenderdatum('2027-02-15')).map((r) => r.geldtVan)).toEqual(['2027-03-01']);
  });

  it('de volgorde waarin de rijen binnenkomen, maakt niet uit', () => {
    const andersom = [...RIJEN].reverse();
    expect(['2027-02-15', '2027-03-01', '2027-04-01'].map((dag) => op(dag, andersom))).toEqual([
      'teammanager Wmo',
      'programmamanager Zorg',
      'programmamanager Zorg',
    ]);
  });

  it('na het intrekken kan er voor dezelfde dag weer iets nieuws komen', () => {
    const opnieuw = [...RIJEN, rij(6, '2027-04-01', 'directeur Zorg')];
    expect(op('2027-04-01', opnieuw)).toBe('directeur Zorg');
    expect(geplandNa(opnieuw, kalenderdatum('2027-02-15'))).toHaveLength(2);
  });

  it('een wijziging van vandaag laat staan wat er later ingaat', () => {
    const vandaag = [...RIJEN, rij(6, '2027-02-15', 'waarnemend teammanager Wmo')];
    expect([op('2027-02-15', vandaag), op('2027-03-01', vandaag)]).toEqual([
      'waarnemend teammanager Wmo',
      'programmamanager Zorg',
    ]);
  });
});
