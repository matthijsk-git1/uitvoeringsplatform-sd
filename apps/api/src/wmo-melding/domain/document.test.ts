import { describe, expect, it } from 'vitest';
import { MAX_ONDERWERP, toetsDocument } from './document.js';

describe('R-018 documenten (besluiten-briefing-d.md punt 7)', () => {
  it('soort en herkomst uit de vaste lijst, het onderwerp kort en niet leeg', () => {
    expect(toetsDocument({ soort: 'offerte', herkomst: 'externe partij', onderwerp: ' traplift ' })).toEqual({
      geldig: true,
      gegevens: { soort: 'offerte', herkomst: 'externe partij', onderwerp: 'traplift' },
    });
    expect(toetsDocument({ soort: 'brief', herkomst: 'inwoner', onderwerp: 'x' })).toEqual({
      geldig: false,
      fout: 'onbekende soort',
    });
    expect(toetsDocument({ soort: 'overig', herkomst: 'buurman', onderwerp: 'x' })).toMatchObject({
      fout: 'onbekende herkomst',
    });
    expect(toetsDocument({ soort: 'overig', herkomst: 'inwoner', onderwerp: '  ' })).toMatchObject({
      fout: 'onderwerp ontbreekt',
    });
    expect(
      toetsDocument({ soort: 'overig', herkomst: 'inwoner', onderwerp: 'x'.repeat(MAX_ONDERWERP + 1) }),
    ).toMatchObject({ fout: 'onderwerp te lang' });
  });
});
