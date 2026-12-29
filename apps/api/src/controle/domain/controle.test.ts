import { describe, expect, it } from 'vitest';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Controle,
  type Controlerij,
  geplandeControles,
  laatsteNummer,
  parseControle,
  staatAan,
} from './controle.js';

// R-078 Welke controle er op een dag aan staat. Synthetisch.
const rij = (volgnummer: number, dag: string, aan: boolean | null, controle: Controle = 'toets'): Controlerij => ({
  volgnummer,
  controle,
  geldtVan: kalenderdatum(dag),
  aan,
});
const RIJEN = [
  rij(1, '2027-03-01', false),
  rij(2, '2027-04-01', true),
  rij(3, '2027-05-01', false),
  rij(4, '2027-05-01', true),
  rij(5, '2027-06-01', false),
  rij(6, '2027-06-01', null),
];
const op = (dag: string, controle: Controle = 'toets') => staatAan(RIJEN, controle, kalenderdatum(dag));

describe('welke controle op een dag aan staat (R-078)', () => {
  it('GC-275: per ingangsdag telt de laatste, wat is ingetrokken telt niet, en zonder vastlegging staat ze aan', () => {
    expect(op('2027-02-28')).toBe(true);
    expect(op('2027-03-01')).toBe(false);
    expect(op('2027-04-01')).toBe(true);
    expect(op('2027-05-01')).toBe(true);
    expect(op('2027-06-01')).toBe(true);
    for (const dag of ['2027-02-28', '2027-03-01', '2027-06-01']) {
      expect([op(dag, 'andere-vaststeller'), op(dag, 'alleen-voor-jezelf')]).toEqual([true, true]);
    }
  });

  it('de volgorde van vastleggen telt, niet die van de rijen', () => {
    const omgekeerd = [...RIJEN].reverse();
    expect(staatAan(omgekeerd, 'toets', kalenderdatum('2027-05-01'))).toBe(true);
  });

  it('gepland is wat er na vandaag nog ingaat, de vroegste eerst', () => {
    const na = (dag: Kalenderdatum) => geplandeControles(RIJEN, 'toets', dag);
    expect(na(kalenderdatum('2027-03-01'))).toEqual([
      { ingangsdag: '2027-04-01', aan: true },
      { ingangsdag: '2027-05-01', aan: true },
    ]);
    expect(na(kalenderdatum('2027-05-01'))).toEqual([]);
  });

  it('elke controle heeft haar eigen laatste nummer', () => {
    const rijen = [...RIJEN, rij(9, '2027-03-01', false, 'alleen-voor-jezelf')];
    expect(laatsteNummer(rijen, 'toets')).toBe(6);
    expect(laatsteNummer(rijen, 'alleen-voor-jezelf')).toBe(9);
    expect(laatsteNummer(rijen, 'andere-vaststeller')).toBe(0);
  });

  it('een onbekende controle in de database is een fout', () => {
    expect(parseControle('toets')).toBe('toets');
    expect(() => parseControle('vier ogen')).toThrow('Onbekende controle: "vier ogen"');
  });
});
