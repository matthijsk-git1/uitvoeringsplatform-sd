import { describe, expect, it } from 'vitest';
import { leesKetenverzenderInstellingen } from './instellingen.js';

describe('instellingen van de ketenverzender (ADR-0038, optie 4A)', () => {
  it('zonder variabelen: elke minuut, opnieuw na vijf minuten, geen hartslag', () => {
    expect(leesKetenverzenderInstellingen({})).toEqual({
      intervalSeconden: 60,
      opnieuwNaSeconden: 300,
      hartslag: undefined,
    });
  });

  it('leest het interval, de wachttijd na een transportfout en het pad van de hartslag', () => {
    expect(
      leesKetenverzenderInstellingen({
        KETENVERZENDER_INTERVAL_SECONDEN: '1',
        KETENVERZENDER_OPNIEUW_NA_SECONDEN: '2',
        KETENVERZENDER_HARTSLAG: '/tmp/hartslag',
      }),
    ).toEqual({ intervalSeconden: 1, opnieuwNaSeconden: 2, hartslag: '/tmp/hartslag' });
  });

  it.each([
    ['KETENVERZENDER_INTERVAL_SECONDEN', '0'],
    ['KETENVERZENDER_INTERVAL_SECONDEN', 'vaak'],
    ['KETENVERZENDER_OPNIEUW_NA_SECONDEN', '0'],
  ])('weigert %s=%s en noemt alleen de naam van de variabele', (naam, waarde) => {
    expect(() => leesKetenverzenderInstellingen({ [naam]: waarde })).toThrow(
      `Ongeldige of ontbrekende configuratie: ${naam}`,
    );
  });
});
