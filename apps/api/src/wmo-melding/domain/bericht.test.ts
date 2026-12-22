import { describe, expect, it } from 'vitest';
import { toetsVoorkeur } from '../../kennisgeving/domain/voorkeur.js';

describe('R-021 de voorkeur voor een kennisgeving (B-007 art. 2:10 lid 1)', () => {
  it('een kennisgeving willen kan alleen met een geldig adres', () => {
    expect(toetsVoorkeur({ adres: ' kees.dehoop@example.org ', wilKennisgeving: true })).toEqual({
      geldig: true,
      voorkeur: { adres: 'kees.dehoop@example.org', wilKennisgeving: true },
    });
    expect(toetsVoorkeur({ wilKennisgeving: true })).toEqual({
      geldig: false,
      fout: 'een kennisgeving vraagt een e-mailadres',
    });
    expect(toetsVoorkeur({ adres: 'geen adres', wilKennisgeving: true })).toEqual({
      geldig: false,
      fout: 'geen geldig e-mailadres',
    });
  });

  it('afmelden mag zonder adres; de fout noemt het adres nooit', () => {
    expect(toetsVoorkeur({ wilKennisgeving: false })).toEqual({
      geldig: true,
      voorkeur: { adres: null, wilKennisgeving: false },
    });
    const fout = toetsVoorkeur({ adres: `geheim${'x'.repeat(260)}@example.org`, wilKennisgeving: false });
    expect(fout).toEqual({ geldig: false, fout: 'geen geldig e-mailadres' });
    expect(toetsVoorkeur({})).toMatchObject({ fout: 'kies of u een kennisgeving wilt' });
  });
});
