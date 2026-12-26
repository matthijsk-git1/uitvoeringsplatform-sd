import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { isOpTijd } from './op-tijd.js';

// R-064 Op tijd aangevraagd (docs/context/inkomen/regels.md). De drie maanden zijn beleid van de gemeente [P].
const toets = (
  aangevraagd: string,
  gemeld: string | null = null,
  ontstaan = '2027-02-01',
  maanden: number | null = 3,
) =>
  isOpTijd({
    kostenOntstaanOp: kalenderdatum(ontstaan),
    aangevraagdOp: kalenderdatum(aangevraagd),
    gemeldOp: gemeld === null ? null : kalenderdatum(gemeld),
    termijnInMaanden: maanden,
  });

describe('op tijd aangevraagd', () => {
  it('V-I13: op 2027-04-30 is op tijd; op 2027-05-10 niet, en dan beoordeelt een mens', () => {
    expect(toets('2027-04-30')).toEqual({ uitkomst: 'op tijd', uiterlijk: '2027-05-01' });
    expect(toets('2027-05-10')).toEqual({ uitkomst: 'te laat', uiterlijk: '2027-05-01' });
  });

  it('de laatste dag telt nog mee', () => {
    expect(toets('2027-05-01').uitkomst).toBe('op tijd');
    expect(toets('2027-05-02').uitkomst).toBe('te laat');
  });

  it('V-I24: een eerdere melding telt, de vroegste dag van de twee', () => {
    expect(toets('2027-05-10', '2027-04-30').uitkomst).toBe('op tijd');
    expect(toets('2027-05-10', '2027-05-05').uitkomst).toBe('te laat');
  });

  it('V-I25: aanvragen vóór de kosten ontstaan is op tijd', () => {
    expect(toets('2027-01-25').uitkomst).toBe('op tijd');
  });

  it('een maand zonder die dag: de eerste dag van de maand erna, in het voordeel van de inwoner', () => {
    expect(toets('2027-02-28', null, '2026-11-30').uiterlijk).toBe('2027-03-01');
  });

  it('heeft de gemeente geen termijn ingesteld, dan zegt het systeem niets over op tijd', () => {
    expect(toets('2027-05-10', null, '2027-02-01', null)).toEqual({
      uitkomst: 'geen termijn ingesteld',
      uiterlijk: null,
    });
  });
});
