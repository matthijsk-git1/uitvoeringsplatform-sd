import { describe, expect, it } from 'vitest';
import { leesBetalerInstellingen } from './instellingen.js';

const OMGEVING = { FINANCIEEL_SYSTEEM: 'nagebootst', FINANCIEEL_SYSTEEM_URL: 'http://127.0.0.1:3004/' };

describe('leesBetalerInstellingen (ADR-0049)', () => {
  it('heeft een standaard voor de wachttijden', () => {
    expect(leesBetalerInstellingen(OMGEVING)).toEqual({
      url: 'http://127.0.0.1:3004',
      intervalSeconden: 60,
      navraagNaSeconden: 3600,
      hartslag: undefined,
    });
  });

  it.each([
    ['FINANCIEEL_SYSTEEM', undefined],
    ['FINANCIEEL_SYSTEEM', 'echt'],
    ['FINANCIEEL_SYSTEEM_URL', 'ftp://voorbeeld.example'],
    ['BETALER_INTERVAL_SECONDEN', '0'],
    ['BETALER_NAVRAAG_NA_SECONDEN', 'vaak'],
  ])('start niet met %s = %s, en noemt alleen de variabele', (naam, waarde) => {
    expect(() => leesBetalerInstellingen({ ...OMGEVING, [naam]: waarde })).toThrow(
      new Error(`Ongeldige of ontbrekende configuratie: ${naam}`),
    );
  });
});
