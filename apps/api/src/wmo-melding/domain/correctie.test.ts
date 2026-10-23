import { describe, expect, it } from 'vitest';
import { correctiestatus, MAX_CORRECTIETEKST, toetsCorrectietekst, verschiltVan } from './correctie.js';
import { LETTERS, type Onderwerp } from './verslag.js';

const zeven = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: null,
  }));

describe('R-017 correctie van het verslag (besluiten-briefing-d.md punt 12)', () => {
  it('de status is afgeleid: open zonder afhandeling, anders de uitkomst', () => {
    expect(correctiestatus(null)).toBe('open');
    expect(correctiestatus({ uitkomst: 'verwerkt' })).toBe('verwerkt');
    expect(correctiestatus({ uitkomst: 'niet overgenomen' })).toBe('niet overgenomen');
  });

  it('een tekst is verplicht en hoogstens 2000 tekens; de fout noemt de tekst zelf niet', () => {
    expect(toetsCorrectietekst('  Ik woon samen. ', 'tekst')).toEqual({ geldig: true, tekst: 'Ik woon samen.' });
    expect(toetsCorrectietekst('   ', 'uitleg')).toEqual({ geldig: false, fout: 'uitleg ontbreekt' });
    expect(toetsCorrectietekst(undefined, 'tekst')).toEqual({ geldig: false, fout: 'tekst ontbreekt' });
    expect(toetsCorrectietekst('x'.repeat(MAX_CORRECTIETEKST + 1), 'tekst')).toEqual({
      geldig: false,
      fout: 'tekst te lang',
    });
    expect(toetsCorrectietekst('x'.repeat(MAX_CORRECTIETEKST), 'tekst').geldig).toBe(true);
  });

  it('verschiltVan: alleen een andere inhoud, reden of herkomst telt', () => {
    expect(verschiltVan(zeven('woont alleen'), zeven('woont alleen'))).toBe(false);
    expect(verschiltVan(zeven('woont samen'), zeven('woont alleen'))).toBe(true);
    const andereHerkomst = zeven('woont alleen').map((o) => (o.letter === 'g' ? { ...o, herkomst: 'gesprek' } : o));
    expect(verschiltVan(andereHerkomst, zeven('woont alleen'))).toBe(true);
  });
});
