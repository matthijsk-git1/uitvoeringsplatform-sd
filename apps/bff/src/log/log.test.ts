import { describe, expect, it } from 'vitest';
import { GEEN_GEMEENTE, logregel, soortVan } from './log.js';

describe('de log van de BFF (ADR-0003)', () => {
  it('begint met de gemeente, of met "-"', () => {
    expect(logregel('vlietdorp', 'tekst')).toBe('vlietdorp: tekst');
    expect(logregel(GEEN_GEMEENTE, 'tekst', new TypeError('geheim'))).toBe('-: tekst: TypeError');
  });

  it('van een fout alleen de naam en een code die op een woord lijkt, nooit de melding', () => {
    expect(soortVan(Object.assign(new Error('adres a@b.example'), { code: 'ECONNRESET' }))).toBe('Error (ECONNRESET)');
    expect(soortVan(Object.assign(new Error('x'), { name: 'met spatie', code: 'a b' }))).toBe('Error');
    expect(soortVan('tekst')).toBe('string');
  });
});
