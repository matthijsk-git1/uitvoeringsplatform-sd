import { describe, expect, it } from 'vitest';
import { INKOMENSDOCUMENTSOORTEN, stukfout, stukkenNa } from './document.js';

// R-063 en R-070 Welk stuk de inwoner kan sturen (docs/context/inkomen/regels.md; V-I25, V-I34).

const INKOMEN = 'bewijs van inkomen';
const kan = (toegekend: boolean | null, gevraagd: Parameters<typeof stukfout>[2] = []) =>
  INKOMENSDOCUMENTSOORTEN.filter((soort) => stukfout(soort, toegekend, gevraagd) === null);

describe('welk stuk de inwoner kan sturen', () => {
  it('tot het besluit het besluit van de Raad, en waar de gemeente om vroeg', () => {
    expect(kan(null)).toEqual(['besluit van de Raad']);
    expect(kan(null, [INKOMEN])).toEqual(['besluit van de Raad', INKOMEN]);
  });

  it('V-I34: na een toekenning een nieuw besluit van de Raad of een bewijs van teruggave, ook als er eerder om iets anders was gevraagd', () => {
    expect(kan(true, [INKOMEN])).toEqual(['besluit van de Raad', 'bewijs van teruggave']);
    expect(stukkenNa(true)).toEqual(kan(true));
    expect(stukfout(INKOMEN, true, [INKOMEN])).toBe('stuk niet gevraagd');
  });

  it('V-I34, punt 7: na een ander besluit niets', () => {
    expect([kan(false, [INKOMEN]), stukkenNa(false)]).toEqual([[], []]);
    expect(stukfout('besluit van de Raad', false, [])).toBe('stuk past niet bij dit besluit');
  });
});
