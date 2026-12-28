import { describe, expect, it } from 'vitest';
import { VERGELEKEN_GEGEVENS, vergelijkPersonen } from './vergelijken.js';

// R-006, AUD-076. Synthetische gegevens.
const SAM = { voornamen: 'Sam', postcode: '0000 ZZ', huisnummer: '7' };

describe('twee personen vergelijken', () => {
  it.each([
    ['alles gelijk', SAM, ['gelijk', 'gelijk', 'gelijk']],
    ['andere voornamen', { ...SAM, voornamen: 'Sam Lee' }, ['verschilt', 'gelijk', 'gelijk']],
    ['verhuisd', { ...SAM, postcode: '0000 YY', huisnummer: '9' }, ['gelijk', 'verschilt', 'verschilt']],
    [
      'dezelfde postcode en toevoeging, anders getypt',
      { ...SAM, postcode: '0000zz', huisnummer: ' 7' },
      ['gelijk', 'gelijk', 'gelijk'],
    ],
    ['een hoofdletter in de voornamen telt (V8)', { ...SAM, voornamen: 'sam' }, ['verschilt', 'gelijk', 'gelijk']],
    ['niets bekend', { voornamen: null, postcode: null, huisnummer: null }, ['onbekend', 'onbekend', 'onbekend']],
  ])('%s', (_naam, ander, verwacht) => {
    const uitkomst = vergelijkPersonen(SAM, ander);
    expect(VERGELEKEN_GEGEVENS.map((g) => uitkomst[g])).toEqual(verwacht);
    expect(vergelijkPersonen(ander, SAM)).toEqual(uitkomst);
  });

  it('de uitkomst bevat alleen of het gelijk is, nooit een gegeven', () => {
    const tekst = JSON.stringify(vergelijkPersonen(SAM, { ...SAM, voornamen: 'Robin' }));
    for (const waarde of ['Sam', 'Robin', '0000', '7']) expect(tekst).not.toContain(waarde);
  });
});
