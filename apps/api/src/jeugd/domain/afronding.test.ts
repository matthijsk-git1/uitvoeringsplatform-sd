import { describe, expect, it } from 'vitest';
import { AFRONDINGSUITKOMSTEN, toetsAfronding } from './afronding.js';

// R-045 en R-046 Hoe het met de toegekende hulp verder ging (docs/context/jeugd/regels.md; AUD-028).
describe('de uitkomst bij een taak over de toewijzing', () => {
  it.each(AFRONDINGSUITKOMSTEN)('"%s" met een toelichting is genoeg', (uitkomst) => {
    expect(toetsAfronding({ uitkomst, toelichting: '  Telefonisch\ngeregeld.  ' })).toEqual({
      afronding: { uitkomst, toelichting: 'Telefonisch\ngeregeld.' },
    });
  });

  it.each([
    ['uitkomst ontbreekt', { uitkomst: '', toelichting: 'Geregeld.' }],
    ['uitkomst ontbreekt', { uitkomst: '  ', toelichting: '' }],
    ['onbekende uitkomst', { uitkomst: 'geregeld', toelichting: 'Geregeld.' }],
    ['toelichting ontbreekt', { uitkomst: 'anders', toelichting: ' \n ' }],
    ['toelichting te lang', { uitkomst: 'anders', toelichting: 'x'.repeat(501) }],
  ] as const)('%s', (fout, invoer) => {
    expect(toetsAfronding(invoer)).toEqual({ fout });
  });

  it('precies 500 tekens past', () => {
    expect(toetsAfronding({ uitkomst: 'anders', toelichting: ` ${'x'.repeat(500)} ` })).toEqual({
      afronding: { uitkomst: 'anders', toelichting: 'x'.repeat(500) },
    });
  });
});
