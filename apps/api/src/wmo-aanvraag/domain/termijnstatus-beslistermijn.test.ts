import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { bepaalTermijnstatusBeslistermijn } from './termijnstatus-beslistermijn.js';

describe('R-027 termijnstatus van de beslistermijn', () => {
  const einde = kalenderdatum('2027-02-22');

  // Concept-case V-E13: de vijf grenzen.
  it.each([
    ['2027-02-16', 'ruim', 6],
    ['2027-02-17', 'let op', 5],
    ['2027-02-21', 'let op', 1],
    ['2027-02-22', 'vandaag', 0],
    ['2027-02-23', 'verstreken', -1],
  ] as const)('V-E13: op peildatum %s is de status %s (%i dagen resterend)', (peildatum, status, resterendeDagen) => {
    expect(bepaalTermijnstatusBeslistermijn(einde, kalenderdatum(peildatum))).toEqual({
      regel: 'R-027',
      status,
      resterendeDagen,
    });
  });

  it('V-E14: op de dag na de aanvraag is er 13 dagen ruim', () => {
    expect(bepaalTermijnstatusBeslistermijn(einde, kalenderdatum('2027-02-09'))).toEqual({
      regel: 'R-027',
      status: 'ruim',
      resterendeDagen: 13,
    });
  });

  it('V-E24: de dag na het einde blijft de termijn verstreken, ook lang daarna', () => {
    expect(bepaalTermijnstatusBeslistermijn(einde, kalenderdatum('2027-04-01')).status).toBe('verstreken');
  });
});
