import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { inWerkvoorraad } from './status.js';
import { nogInAfgerond } from './afgerond.js';

// R-004 De lijst met afgeronde zaken van de consulent (docs/context/wmo-melding/regels.md).

const op = (afgerondOp: string, peildatum: string) =>
  nogInAfgerond(kalenderdatum(afgerondOp), kalenderdatum(peildatum));

describe('nogInAfgerond (R-004)', () => {
  it('GC-255: tot en met de laatste dag voor bezwaar, met Tweede Paasdag ertussen', () => {
    expect(inWerkvoorraad('afgerond')).toBe(false);
    expect(
      ['2027-02-15', '2027-03-29', '2027-03-30', '2027-03-31'].map((peildatum) => op('2027-02-15', peildatum)),
    ).toEqual([true, true, true, false]);
  });

  it('niet vóór de dag van afronden', () => {
    expect(op('2027-02-15', '2027-02-14')).toBe(false);
  });

  it('buiten de feestdagentabel zes weken zonder verschuiving, in plaats van een fout (ADR-0015)', () => {
    // Zondag 11 april 2060 valt zes weken na 29 februari 2060; de tabel zegt niets over de dag erna.
    expect(op('2060-02-29', '2060-04-11')).toBe(true);
    expect(op('2060-02-29', '2060-04-12')).toBe(false);
  });
});
