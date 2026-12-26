import { describe, expect, it } from 'vitest';
import { leesProgrammaversie } from './programmaversie.js';

describe('leesProgrammaversie (R-030, AUD-073)', () => {
  it('geeft de versie uit de omgeving', () => {
    const commit = '4ae466f0c1d2e3f405162738495a6b7c8d9e0f12';
    expect(leesProgrammaversie({ PROGRAMMAVERSIE: commit })).toBe(commit);
    expect(leesProgrammaversie({ PROGRAMMAVERSIE: `${commit}-gewijzigd` })).toBe(`${commit}-gewijzigd`);
  });

  it.each([[{}], [{ PROGRAMMAVERSIE: '' }], [{ PROGRAMMAVERSIE: undefined }]])(
    'zonder waarde is de versie onbekend (%o)',
    (omgeving) => {
      expect(leesProgrammaversie(omgeving)).toBe('onbekend');
    },
  );

  it.each([['met spatie'], ['a'.repeat(101)], ['regel\neinde'], ["';--"]])('weigert %o', (versie) => {
    expect(() => leesProgrammaversie({ PROGRAMMAVERSIE: versie })).toThrow('PROGRAMMAVERSIE');
  });
});
