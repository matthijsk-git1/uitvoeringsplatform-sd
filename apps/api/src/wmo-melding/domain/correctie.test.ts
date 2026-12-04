import { describe, expect, it } from 'vitest';
import {
  correctiestatus,
  MAX_CORRECTIETEKST,
  toetsCorrectietekst,
  verschillenPerOnderwerp,
  verschiltVan,
} from './correctie.js';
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

describe('R-017 de verschillen tussen twee versies, per onderwerp (#273, B10)', () => {
  it('alle zeven letters, in volgorde; ongewijzigd zonder inhoud, gewijzigd met wat er stond en wat er kwam', () => {
    const vorige = zeven('woont alleen');
    const nieuwe = zeven('woont samen').map((o) =>
      o.letter === 'd' ? { ...o, inhoud: null, nietVanToepassingReden: 'Synthetisch: geen mantelzorger' } : o,
    );

    const verschillen = verschillenPerOnderwerp(vorige, nieuwe);

    expect(verschillen.map((v) => v.letter)).toEqual([...LETTERS]);
    expect(verschillen.filter((v) => v.stand === 'gewijzigd').map((v) => v.letter)).toEqual(['a', 'd']);
    expect(verschillen[0]).toEqual({
      letter: 'a',
      stand: 'gewijzigd',
      vorige: { inhoud: 'woont alleen', nietVanToepassingReden: null, herkomst: null },
      nieuwe: { inhoud: 'woont samen', nietVanToepassingReden: null, herkomst: null },
    });
    expect(verschillen[3]).toMatchObject({
      vorige: { inhoud: 'Synthetisch: onderwerp d', nietVanToepassingReden: null },
      nieuwe: { inhoud: null, nietVanToepassingReden: 'Synthetisch: geen mantelzorger' },
    });
    expect(verschillen[1]).toEqual({ letter: 'b', stand: 'ongewijzigd' });
  });

  it('alleen een andere herkomst is ook een verandering; een ontbrekend onderwerp is leeg', () => {
    const vorige = zeven('woont alleen');
    const nieuwe = vorige
      .filter((o) => o.letter !== 'g')
      .map((o) => (o.letter === 'e' ? { ...o, herkomst: 'gesprek' } : o));

    const gewijzigd = verschillenPerOnderwerp(vorige, nieuwe).filter((v) => v.stand === 'gewijzigd');

    expect(gewijzigd.map((v) => v.letter)).toEqual(['e', 'g']);
    expect(gewijzigd[1]).toMatchObject({ nieuwe: { inhoud: null, nietVanToepassingReden: null, herkomst: null } });
  });
});
