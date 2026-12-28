import { describe, expect, it } from 'vitest';
import { kalenderdatum } from './kalenderdatum.js';
import { toetsVerzenddag } from './verzenddag.js';

describe('de dag waarop een besluit op de post ging', () => {
  const feiten = { dagtekening: kalenderdatum('2027-02-15'), vandaag: kalenderdatum('2027-02-18') };

  it.each(['2027-02-15', '2027-02-17', ' 2027-02-18 '])('"%s" kan', (dag) => {
    expect(toetsVerzenddag(dag, feiten)).toEqual({ geldig: true, dag: dag.trim() });
  });

  it.each([
    ['', 'verzenddag is geen datum'],
    ['17 februari 2027', 'verzenddag is geen datum'],
    ['2027-02-30', 'verzenddag is geen datum'],
    ['2027-02-19', 'verzenddag in de toekomst'],
    ['2027-02-14', 'verzenddag voor het vaststellen'],
  ])('"%s" geeft "%s"', (dag, fout) => {
    expect(toetsVerzenddag(dag, feiten)).toEqual({ geldig: false, fout });
  });
});
