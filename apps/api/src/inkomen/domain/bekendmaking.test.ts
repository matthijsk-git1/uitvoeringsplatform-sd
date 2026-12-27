import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { kanaalBij, maakBekend } from './bekendmaking.js';

describe('bekendmaken (R-068)', () => {
  it('via het portaal alleen als de inwoner daarmee instemde', () => {
    expect(kanaalBij({ instemmingPortaalOp: '2027-02-08T09:15:00.000Z' })).toBe('portaal');
    expect(kanaalBij({ instemmingPortaalOp: null })).toBe('post');
  });

  it.each([
    ['2027-02-24', '2027-04-07'],
    // Zes weken na 5 april is maandag 17 mei: tweede pinksterdag.
    ['2027-04-05', '2027-05-18'],
    // Zes weken na 27 februari is een zaterdag.
    ['2027-02-27', '2027-04-12'],
  ])('bekendgemaakt op %s: bezwaar kan tot en met %s', (dag, bezwaarTot) => {
    const bekendgemaaktOp = kalenderdatum(dag);
    expect(maakBekend('post', bekendgemaaktOp)).toEqual({ kanaal: 'post', bekendgemaaktOp, bezwaarTot });
  });
});
