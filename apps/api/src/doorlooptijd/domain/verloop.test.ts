import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { metWissels, naAanbieden } from './verloop.js';

// R-086 van wmo-melding: het verloop van een afgeronde zaak, voor elk domein gelijk (ADR-0053).

const d = kalenderdatum;

describe('metWissels', () => {
  const verloop = [
    { stap: 'werk', sinds: d('2027-03-01') },
    { stap: 'klaar', sinds: d('2027-03-20') },
  ] as const;
  const met = (wissels: readonly (readonly [string, boolean])[]) =>
    metWissels<'werk' | 'klaar' | 'toewijzen'>(
      verloop,
      wissels.map(([op, metConsulent]) => ({ op: d(op), metConsulent })),
      'toewijzen',
    ).map((b) => `${b.stap} ${b.sinds}`);

  it('tot de eerste consulent, en na een ander team, wacht de zaak op een teamleider', () => {
    expect(
      met([
        ['2027-03-03', true],
        ['2027-03-08', true],
        ['2027-03-10', false],
        ['2027-03-12', true],
      ]),
    ).toEqual([
      'toewijzen 2027-03-01',
      'werk 2027-03-03',
      'werk 2027-03-08',
      'toewijzen 2027-03-10',
      'werk 2027-03-12',
      'klaar 2027-03-20',
    ]);
  });

  it('zonder vastgelegde wissels is er steeds een consulent', () => {
    expect(met([])).toEqual(['werk 2027-03-01', 'klaar 2027-03-20']);
  });

  it('twee wissels op één dag: het einde van de dag telt, en niets begint vóór de ontvangst', () => {
    expect(
      met([
        ['2027-02-27', false],
        ['2027-03-01', true],
      ]),
    ).toEqual(['werk 2027-03-01', 'klaar 2027-03-20']);
  });
});

describe('naAanbieden', () => {
  const aangeboden = (op: string, teruggestuurdOp: string | null = null) => ({
    op: d(op),
    daarna: [{ stap: 'vaststellen', sinds: d(op) }] as const,
    teruggestuurdOp: teruggestuurdOp === null ? null : d(teruggestuurdOp),
  });
  const na = (...aanbiedingen: ReturnType<typeof aangeboden>[]) =>
    naAanbieden<'voorbereiden' | 'vaststellen'>(aanbiedingen, 'voorbereiden').map((b) => `${b.stap} ${b.sinds}`);

  it('teruggestuurd: voorbereiden begint opnieuw', () => {
    expect(na(aangeboden('2027-03-05', '2027-03-08'), aangeboden('2027-03-10'))).toEqual([
      'vaststellen 2027-03-05',
      'voorbereiden 2027-03-08',
      'vaststellen 2027-03-10',
    ]);
  });

  it('vervallen: de dagen tot het nieuwe voorstel tellen als voorbereiden', () => {
    expect(na(aangeboden('2027-03-05'), aangeboden('2027-03-10'))).toEqual([
      'voorbereiden 2027-03-05',
      'vaststellen 2027-03-10',
    ]);
  });
});
