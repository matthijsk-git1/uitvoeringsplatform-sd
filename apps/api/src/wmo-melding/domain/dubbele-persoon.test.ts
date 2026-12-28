import { describe, expect, it } from 'vitest';
import { toetsGeenDubbele } from './dubbele-persoon.js';

// R-006, AUD-076.
const GELIJK = { voornamen: 'gelijk', postcode: 'gelijk', huisnummer: 'gelijk' } as const;
const VERHUISD = { ...GELIJK, postcode: 'verschilt' } as const;

describe('de reden dat het geen dubbele persoon is', () => {
  it.each([
    ['identiteit vastgesteld', GELIJK, { geldig: true, reden: 'identiteit vastgesteld' }],
    ['gegevens verschillen', VERHUISD, { geldig: true, reden: 'gegevens verschillen' }],
    ['gegevens verschillen', GELIJK, { geldig: false, fout: 'gegevens verschillen niet' }],
    ['gegevens verschillen', { ...GELIJK, postcode: 'onbekend' }, { geldig: false, fout: 'gegevens verschillen niet' }],
    [undefined, VERHUISD, { geldig: false, fout: 'reden ontbreekt' }],
    [' ', VERHUISD, { geldig: false, fout: 'reden ontbreekt' }],
    ['het is iemand anders', VERHUISD, { geldig: false, fout: 'onbekende reden' }],
  ] as const)('%s bij %j: %j', (reden, vergelijking, verwacht) => {
    expect(toetsGeenDubbele(reden, vergelijking)).toEqual(verwacht);
  });
});
