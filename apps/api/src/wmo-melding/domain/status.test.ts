import { describe, expect, it } from 'vitest';
import { inTeamwerkvoorraad, inWerkvoorraad, isKlaar, pakOp, parseStatus, toonstatus } from './status.js';

describe('R-004 status van een melding', () => {
  it('nieuw + oppakken: in behandeling, met uitleg', () => {
    const uitkomst = pakOp('nieuw');

    expect(uitkomst).toMatchObject({ regel: 'R-004', uitkomst: 'opgepakt', status: 'in behandeling' });
    expect(uitkomst.uitleg).toContain('in behandeling');
  });

  it('in behandeling + oppakken: ongewijzigd, geen fout (S4)', () => {
    expect(pakOp('in behandeling')).toMatchObject({
      regel: 'R-004',
      uitkomst: 'ongewijzigd',
      status: 'in behandeling',
    });
  });

  it('afgerond + oppakken: geweigerd, status blijft afgerond (S3, S4)', () => {
    const uitkomst = pakOp('afgerond');

    expect(uitkomst).toMatchObject({ regel: 'R-004', uitkomst: 'geweigerd', status: 'afgerond' });
    expect(uitkomst.uitleg).toContain('afgerond');
  });

  it('nieuw en in behandeling staan in de werkvoorraad, afgerond niet (S2)', () => {
    expect(inWerkvoorraad('nieuw')).toBe(true);
    expect(inWerkvoorraad('in behandeling')).toBe(true);
    expect(inWerkvoorraad('afgerond')).toBe(false);
  });

  it('de teamwerkvoorraad toont een afgeronde melding alleen zolang ze een open taak heeft (ADR-0038, optie 6A)', () => {
    expect(inTeamwerkvoorraad('nieuw', false)).toBe(true);
    expect(inTeamwerkvoorraad('in behandeling', true)).toBe(true);
    expect(inTeamwerkvoorraad('afgerond', false)).toBe(false);
    expect(inTeamwerkvoorraad('afgerond', true)).toBe(true);
  });

  it('gesloten is afgeleid: de bewaarde status blijft, en telt weer na het heropenen (R-092 van wmo-aanvraag)', () => {
    expect(toonstatus({ status: 'in behandeling', gesloten: true })).toBe('gesloten');
    expect(toonstatus({ status: 'in behandeling', gesloten: false })).toBe('in behandeling');
    expect(toonstatus({ status: 'nieuw' })).toBe('nieuw');
    expect(['nieuw', 'in behandeling', 'afgerond', 'gesloten'].filter((s) => isKlaar(s as 'nieuw'))).toEqual([
      'afgerond',
      'gesloten',
    ]);
    expect(inWerkvoorraad('gesloten')).toBe(false);
    expect(inTeamwerkvoorraad('gesloten', false)).toBe(false);
    expect(inTeamwerkvoorraad('gesloten', true)).toBe(true);
  });

  it('een gesloten zaak oppakken: geweigerd, en de status verandert niet', () => {
    expect(pakOp('nieuw', true)).toMatchObject({ uitkomst: 'geweigerd', status: 'nieuw' });
  });

  it('kent precies drie statussen', () => {
    expect(parseStatus('nieuw')).toBe('nieuw');
    expect(parseStatus('in behandeling')).toBe('in behandeling');
    expect(parseStatus('afgerond')).toBe('afgerond');
    expect(() => parseStatus('opgepakt')).toThrow();
    expect(() => parseStatus('')).toThrow();
  });
});
