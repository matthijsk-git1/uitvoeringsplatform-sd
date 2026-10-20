import { describe, expect, it } from 'vitest';
import { DOELEN } from './doel.js';

describe('R-005 doel van een raadpleging of handeling', () => {
  it('elk doel heeft een unieke code', () => {
    const codes = DOELEN.map((d) => d.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it.each(DOELEN)('$code heeft een grondslag: een bron uit het register of een eigen productregel', ({ grondslag }) => {
    expect(grondslag).toMatch(/^(?:[BI]-\d{3}\b|Eigen productregel\b)/);
  });

  it.each(DOELEN)('$code heeft een omschrijving', ({ omschrijving }) => {
    expect(omschrijving.trim()).not.toBe('');
  });
});
