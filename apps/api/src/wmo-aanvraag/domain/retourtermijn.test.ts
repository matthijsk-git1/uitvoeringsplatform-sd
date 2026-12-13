import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel } from '../../wmo-melding/domain/feestdagen.js';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { bepaalRetourtermijn, retourberichtUitgebleven } from './retourtermijn.js';

// R-032 (docs/context/wmo-aanvraag/regels.md); concept-cases V-K5 en V-K6.
const d = kalenderdatum;

describe('R-032 de retourtermijn van drie werkdagen (V-K5)', () => {
  it.each([
    ['(a) verzonden op maandag', '2027-02-22', '2027-02-25', '2027-02-26'],
    ['(b) verzonden op donderdag: het weekend telt niet', '2027-02-25', '2027-03-02', '2027-03-03'],
    [
      '(c) verzonden vlak voor Pasen: Goede Vrijdag en tweede paasdag tellen niet',
      '2027-03-25',
      '2027-04-01',
      '2027-04-02',
    ],
  ])('%s', (_, verzenddag, einddatum, taakVanaf) => {
    expect(bepaalRetourtermijn(d(verzenddag))).toEqual({
      regel: 'R-032',
      verzenddag,
      einddatum,
      taakVanaf,
    });
  });

  it('eindigt de termijn op vrijdag, dan is de taak er op maandag', () => {
    // Verzonden op dinsdag 2027-02-16: woensdag, donderdag en vrijdag zijn de drie werkdagen.
    expect(bepaalRetourtermijn(d('2027-02-16'))).toMatchObject({ einddatum: '2027-02-19', taakVanaf: '2027-02-22' });
  });

  it('verzonden op zaterdag: maandag is de eerste werkdag', () => {
    expect(bepaalRetourtermijn(d('2027-02-20')).einddatum).toBe('2027-02-24');
  });

  it('buiten de feestdagentabel: een fout, geen gok (ADR-0015)', () => {
    expect(() => bepaalRetourtermijn(d('2099-01-04'))).toThrow(BuitenFeestdagentabel);
  });
});

describe('R-032 het retourbericht blijft uit (V-K6)', () => {
  // Verzonden op maandag 2027-02-15: de termijn loopt tot en met donderdag 2027-02-18.
  it('op de laatste dag van de termijn nog niet', () => {
    expect(retourberichtUitgebleven(d('2027-02-15'), d('2027-02-18'))).toBe(false);
  });

  it('op de eerste werkdag na de termijn wel', () => {
    expect(retourberichtUitgebleven(d('2027-02-15'), d('2027-02-19'))).toBe(true);
  });

  it('in het weekend na een termijn die op vrijdag eindigt nog niet; op maandag wel', () => {
    expect(retourberichtUitgebleven(d('2027-02-16'), d('2027-02-20'))).toBe(false);
    expect(retourberichtUitgebleven(d('2027-02-16'), d('2027-02-21'))).toBe(false);
    expect(retourberichtUitgebleven(d('2027-02-16'), d('2027-02-22'))).toBe(true);
  });

  it('en daarna blijft het zo', () => {
    expect(retourberichtUitgebleven(d('2027-02-15'), d('2027-03-15'))).toBe(true);
  });
});
