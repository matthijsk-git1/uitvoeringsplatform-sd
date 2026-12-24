import { describe, expect, it } from 'vitest';
import { dagenTussen, formatteerLang, jaar, kalenderdatum, plusDagen, weekdag } from './kalenderdatum.js';

describe('kalenderdatum', () => {
  it('accepteert een geldige datum', () => {
    expect(kalenderdatum('2026-11-02')).toBe('2026-11-02');
  });

  it.each(['2026-02-30', '0000-01-01', '2026-13-01', '2026-2-3', '02-11-2026', '2026-11-02T00:00:00Z', ''])(
    'weigert %j',
    (tekst) => {
      expect(() => kalenderdatum(tekst)).toThrow(/Ongeldige kalenderdatum/);
    },
  );

  it('telt dagen op over maand- en jaargrenzen', () => {
    expect(plusDagen(kalenderdatum('2026-11-30'), 1)).toBe('2026-12-01');
    expect(plusDagen(kalenderdatum('2026-12-31'), 1)).toBe('2027-01-01');
    expect(plusDagen(kalenderdatum('2026-11-02'), 42)).toBe('2026-12-14');
  });

  it('kent de weekdag', () => {
    expect(weekdag(kalenderdatum('2026-11-02'))).toBe('maandag');
    expect(weekdag(kalenderdatum('2026-12-19'))).toBe('zaterdag');
    expect(weekdag(kalenderdatum('2026-12-20'))).toBe('zondag');
  });

  it('telt de dagen van de ene datum tot de andere', () => {
    expect(dagenTussen(kalenderdatum('2026-11-03'), kalenderdatum('2026-11-18'))).toBe(15);
    expect(dagenTussen(kalenderdatum('2026-11-19'), kalenderdatum('2026-11-18'))).toBe(-1);
  });

  it('kent het jaar en schrijft de datum voluit', () => {
    expect(jaar(kalenderdatum('2027-03-29'))).toBe(2027);
    expect(formatteerLang(kalenderdatum('2026-12-14'))).toBe('14 december 2026');
    expect(formatteerLang(kalenderdatum('2027-03-01'))).toBe('1 maart 2027');
  });
});
