import { describe, expect, it } from 'vitest';
import { inTeamwerkvoorraad, inWerkvoorraad, pakOp, parseStatus } from './status.js';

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

  it('kent precies drie statussen', () => {
    expect(parseStatus('nieuw')).toBe('nieuw');
    expect(parseStatus('in behandeling')).toBe('in behandeling');
    expect(parseStatus('afgerond')).toBe('afgerond');
    expect(() => parseStatus('opgepakt')).toThrow();
    expect(() => parseStatus('')).toThrow();
  });
});
