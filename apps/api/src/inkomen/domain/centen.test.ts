import { describe, expect, it } from 'vitest';
import { centen, formatteerBedrag, HOOGSTE_BEDRAG, minderMaarNietOnderNul } from './centen.js';

describe('centen (R-067)', () => {
  it.each([-1, 0.5, 144_805.5, Number.NaN, Number.POSITIVE_INFINITY, HOOGSTE_BEDRAG + 1])('weigert %s', (waarde) => {
    expect(() => centen(waarde)).toThrow('geheel aantal centen');
  });

  it('noemt het geweigerde bedrag niet in de fout (R-072)', () => {
    expect(() => centen(-123_456)).toThrow(expect.objectContaining({ message: expect.not.stringContaining('123') }));
  });

  it('aftrekken komt nooit onder nul', () => {
    expect(minderMaarNietOnderNul(centen(500), centen(200))).toBe(300);
    expect(minderMaarNietOnderNul(centen(200), centen(500))).toBe(0);
  });

  it.each([
    [0, '€ 0,00'],
    [5, '€ 0,05'],
    [37_404, '€ 374,04'],
    [144_805, '€ 1.448,05'],
    [123_456_789, '€ 1.234.567,89'],
  ])('schrijft %i als %s', (bedrag, tekst) => {
    expect(formatteerBedrag(centen(bedrag))).toBe(tekst);
  });
});
