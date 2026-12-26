import { describe, expect, it } from 'vitest';
import { INKOMEN_DOELEN } from '../../inkomen/domain/inkomen-doelen.js';
import { JEUGD_DOELEN } from '../../jeugd/domain/jeugd-doelen.js';
import { WMO_DOELEN } from '../../wmo-melding/domain/wmo-doelen.js';
import { DOELEN } from './doel.js';
import { GEDEELDE_DOELEN } from './gedeelde-doelen.js';

describe('R-005 doel van een raadpleging of handeling', () => {
  it('elk doel heeft een unieke code', () => {
    const codes = DOELEN.map((d) => d.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('de lijst telt de gedeelde doelen en die van elk domein op, elk met het eigen domein (ADR-0042)', () => {
    expect(DOELEN).toEqual([...GEDEELDE_DOELEN, ...WMO_DOELEN, ...JEUGD_DOELEN, ...INKOMEN_DOELEN]);
    expect(new Set(GEDEELDE_DOELEN.map((d) => d.domein))).toEqual(new Set([null]));
    expect(new Set(WMO_DOELEN.map((d) => d.domein))).toEqual(new Set(['wmo']));
    expect(new Set(JEUGD_DOELEN.map((d) => d.domein))).toEqual(new Set(['jeugd']));
    expect(new Set(INKOMEN_DOELEN.map((d) => d.domein))).toEqual(new Set(['inkomen']));
  });

  it.each(DOELEN)('$code heeft een grondslag: een bron uit het register of een eigen productregel', ({ grondslag }) => {
    expect(grondslag).toMatch(/^(?:[BI]-\d{3}\b|Eigen productregel\b)/);
  });

  it.each(DOELEN)('$code heeft een omschrijving', ({ omschrijving }) => {
    expect(omschrijving.trim()).not.toBe('');
  });
});
