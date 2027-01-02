import { describe, expect, it } from 'vitest';
import {
  LEGE_VERWIJZINGSTOETS,
  leesVerwijzingstoets,
  onbeantwoord,
  TOELICHTING_MAX,
  toetsHoudtTegen,
  type Toetsinvoer,
} from './verwijzingstoets.js';

// R-113: drie vragen, en geen vraag of de hulp nodig is (GC-352, V-J36).
const LEEG: Toetsinvoer = {
  woonplaats: { uitkomst: '', grond: '' },
  woonplaatsToelichting: '',
  verwijzing: null,
  verwijzingToelichting: '',
  contract: null,
  contractToelichting: '',
};
const JA = { ...LEGE_VERWIJZINGSTOETS, verwijzing: true, contract: true };

describe('R-113 de toets van een verwijzing', () => {
  it('onvolledig mag, en een lege toelichting is er geen', () => {
    expect(
      leesVerwijzingstoets({ ...LEEG, contract: true, contractToelichting: '  ', verwijzingToelichting: ' x ' }),
    ).toEqual({
      geldig: true,
      toets: { ...LEGE_VERWIJZINGSTOETS, contract: true, verwijzingToelichting: 'x' },
      woonplaats: null,
    });
  });

  it('een toelichting is begrensd, en de woonplaats volgt R-047', () => {
    const teLang = 'x'.repeat(TOELICHTING_MAX + 1);
    for (const veld of ['woonplaatsToelichting', 'verwijzingToelichting', 'contractToelichting'] as const) {
      expect(leesVerwijzingstoets({ ...LEEG, [veld]: teLang })).toEqual({ geldig: false, fout: 'toelichting te lang' });
    }
    expect(leesVerwijzingstoets({ ...LEEG, woonplaats: { uitkomst: 'ergens', grond: '' } })).toMatchObject({
      geldig: false,
    });
  });

  it('noemt elke vraag zonder antwoord', () => {
    expect(onbeantwoord(LEGE_VERWIJZINGSTOETS, undefined)).toEqual([
      'toets woonplaats',
      'toets verwijzing',
      'toets contract',
    ]);
    expect(onbeantwoord({ ...JA, contract: false }, 'in deze gemeente')).toEqual([]);
  });

  it('nee op de verwijzing gaat voor nee op het contract', () => {
    expect(toetsHoudtTegen(JA)).toBeNull();
    expect(toetsHoudtTegen(LEGE_VERWIJZINGSTOETS)).toBeNull();
    expect(toetsHoudtTegen({ ...JA, contract: false })).toBe('past niet binnen het contract');
    expect(toetsHoudtTegen({ ...JA, contract: false, verwijzing: false })).toBe('geen geldige verwijzing');
  });
});
