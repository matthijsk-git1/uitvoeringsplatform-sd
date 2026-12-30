import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { dagenPerStap, duurVan, MINSTE_AANTAL, terugblikOp, terugblikVanaf, type Traject } from './terugblik.js';

// R-086 van wmo-melding: hoelang stappen duurden, voor elk domein gelijk (ADR-0053).

const d = kalenderdatum;
const PEILDATUM = d('2027-03-31');

describe('dagenPerStap', () => {
  it('telt per stap de dagen tot de volgende, en telt rondes bij elkaar op', () => {
    const verloop = [
      { stap: 'voorbereiden', sinds: d('2027-03-01') },
      { stap: 'vaststellen', sinds: d('2027-03-05') },
      { stap: 'voorbereiden', sinds: d('2027-03-08') },
      { stap: 'vaststellen', sinds: d('2027-03-10') },
    ] as const;
    expect([...dagenPerStap(verloop, d('2027-03-11'))]).toEqual([
      ['voorbereiden', 6],
      ['vaststellen', 4],
    ]);
  });

  it('een stap die dezelfde dag klaar was, duurde nul dagen', () => {
    expect([...dagenPerStap([{ stap: 'a', sinds: d('2027-03-01') }], d('2027-03-01'))]).toEqual([['a', 0]]);
  });

  it('een dag die eerder ligt dan de vorige, telt niet negatief', () => {
    const verloop = [
      { stap: 'a', sinds: d('2027-03-05') },
      { stap: 'b', sinds: d('2027-03-03') },
    ] as const;
    expect([...dagenPerStap(verloop, d('2027-03-06'))]).toEqual([
      ['a', 0],
      ['b', 1],
    ]);
  });

  it('wat er na het einde gebeurde, telt niet mee', () => {
    const verloop = [
      { stap: 'a', sinds: d('2027-03-01') },
      { stap: 'b', sinds: d('2027-03-15') },
      { stap: 'b', sinds: d('2027-03-30') },
      { stap: 'a', sinds: d('2027-04-02') },
    ] as const;
    expect([...dagenPerStap(verloop, d('2027-03-20'))]).toEqual([
      ['a', 14],
      ['b', 5],
    ]);
  });
});

describe('duurVan', () => {
  it('de middelste zaak, en de zaak waarbinnen negen van de tien klaar waren', () => {
    expect(duurVan([10, 1, 2, 3, 4, 5, 6, 7, 8, 90])).toEqual({ aantal: 10, meestal: 5, negenVanTien: 10 });
    expect(duurVan([1, 2, 3, 4, 90])).toEqual({ aantal: 5, meestal: 3, negenVanTien: 90 });
  });

  it('bij minder dan vijf zaken geen cijfers, ook niet hoeveel het er waren', () => {
    expect(MINSTE_AANTAL).toBe(5);
    expect(duurVan([1, 2, 3, 4])).toBeNull();
    expect(duurVan([])).toBeNull();
  });
});

describe('terugblikOp', () => {
  const traject = (klaarOp: string, a: number, i?: number): Traject<'a' | 'i'> => ({
    klaarOp: d(klaarOp),
    dagen: new Map<'a' | 'i', number>([['a', a], ...(i === undefined ? [] : [['i', i] as const])]),
  });
  const wachtOp = { a: 'consulent', i: 'inwoner' } as const;

  it('telt alleen wat klaar kwam in de laatste drie maanden, en splitst de tijd bij de inwoner af', () => {
    const besluiten = [
      traject('2026-12-31', 99),
      traject('2027-01-01', 1, 10),
      traject('2027-02-01', 2, 20),
      traject('2027-02-02', 3, 30),
      traject('2027-03-01', 4, 40),
      traject('2027-03-31', 5),
      traject('2027-04-01', 99),
    ];
    const { geheel, gemeente, inwoner, stappen } = terugblikOp(besluiten, [], wachtOp, PEILDATUM);
    expect(terugblikVanaf(PEILDATUM)).toBe('2027-01-01');
    expect(geheel).toEqual({ aantal: 5, meestal: 22, negenVanTien: 44 });
    expect(gemeente).toEqual({ aantal: 5, meestal: 3, negenVanTien: 5 });
    // De zaak waarin niets op de inwoner wachtte, telt hier als nul dagen.
    expect(inwoner).toEqual({ aantal: 5, meestal: 20, negenVanTien: 40 });
    expect(stappen.get('a')).toEqual({ aantal: 5, meestal: 3, negenVanTien: 5 });
    // Vier zaken kwamen in deze stap: te weinig.
    expect(stappen.get('i')).toBeNull();
  });

  it('wat na het besluit komt, telt per stap en niet in het geheel', () => {
    const na = [3, 4, 5, 6, 7].map((dagen) => traject('2027-03-02', dagen));
    const uit = terugblikOp([], na, wachtOp, PEILDATUM);
    expect(uit.geheel).toBeNull();
    expect(uit.stappen.get('a')).toEqual({ aantal: 5, meestal: 5, negenVanTien: 7 });
  });
});
