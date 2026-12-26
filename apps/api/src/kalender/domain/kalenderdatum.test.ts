import { describe, expect, it } from 'vitest';
import { dagenTussen, formatteerLang, jaar, kalenderdatum, plusDagen, plusMaanden, weekdag } from './kalenderdatum.js';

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

describe('plusMaanden', () => {
  it.each([
    ['2027-02-01', 12, '2028-02-01'],
    ['1961-01-01', 3, '1961-04-01'],
    ['2027-11-15', 3, '2028-02-15'],
    ['2027-11-30', 3, '2028-03-01'],
    ['2027-01-31', 0, '2027-01-31'],
  ])('%s plus %d maanden is %s', (datum, maanden, verwacht) => {
    expect(plusMaanden(kalenderdatum(datum), maanden)).toBe(verwacht);
  });
});
