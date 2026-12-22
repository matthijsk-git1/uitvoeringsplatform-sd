import { describe, expect, it } from 'vitest';
import type { GemeenteDatabases } from '../../gemeente/gemeente-databases.js';
import { kiesGezagsbron } from './gezagsbron-keuze.js';

// Dreigingsmodel `jeugd.md` JG-E2: geen gezagsbron zonder expliciete keuze, en geen waarde die de toets uitzet (R-039).
const databases = {} as GemeenteDatabases;

describe('de keuze van de gezagsbron', () => {
  it('nagebootst, als de omgeving dat zegt', () => {
    expect(kiesGezagsbron({ GEZAGSBRON: 'nagebootst' }, databases).naam).toBe('nagebootste gezagsbron');
  });

  it.each([undefined, '', 'uit', 'geen', 'Nagebootst'])('met %j start de API niet', (waarde) => {
    expect(() => kiesGezagsbron({ GEZAGSBRON: waarde }, databases)).toThrow(
      /^Ongeldige of ontbrekende configuratie: GEZAGSBRON$/,
    );
  });
});
