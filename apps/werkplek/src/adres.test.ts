import { describe, expect, it } from 'vitest';
import { leesPad, leesPeildatum, metPeildatum } from './adres';

describe('leesPad', () => {
  it('de startpagina', () => {
    expect(leesPad('/', '/')).toEqual({});
    expect(leesPad('/', '/meldingen/M-1')).toBeUndefined();
  });

  it('een deel met :naam, gedecodeerd; een / aan het eind telt niet mee', () => {
    expect(leesPad('/meldingen/:id', '/meldingen/M-1')).toEqual({ id: 'M-1' });
    expect(leesPad('/meldingen/:id', '/meldingen/M-1/')).toEqual({ id: 'M-1' });
    expect(leesPad('/meldingen/:id', '/meldingen/M%2010')).toEqual({ id: 'M 10' });
  });

  it('meer delen', () => {
    expect(leesPad('/meldingen/:id/correcties/:correctie', '/meldingen/M-1/correcties/CV-2')).toEqual({
      id: 'M-1',
      correctie: 'CV-2',
    });
  });

  it('past niet: een ander aantal delen, een ander vast deel, een leeg deel of een kapotte codering', () => {
    expect(leesPad('/meldingen/:id', '/meldingen')).toBeUndefined();
    expect(leesPad('/meldingen/:id', '/meldingen/M-1/verslag')).toBeUndefined();
    expect(leesPad('/meldingen/:id', '/zaken/M-1')).toBeUndefined();
    expect(leesPad('/meldingen/:id', '/meldingen//')).toBeUndefined();
    expect(leesPad('/meldingen/:id', '/meldingen/%E0')).toBeUndefined();
  });
});

describe('peildatum', () => {
  it('alleen in de vorm JJJJ-MM-DD', () => {
    expect(leesPeildatum('?peildatum=2026-11-16')).toBe('2026-11-16');
    expect(leesPeildatum('?peildatum=morgen')).toBeUndefined();
    expect(leesPeildatum('')).toBeUndefined();
  });

  it('gaat mee in een link', () => {
    expect(metPeildatum('/', '2026-11-16')).toBe('/?peildatum=2026-11-16');
    expect(metPeildatum('/', undefined)).toBe('/');
  });
});
