import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalTermijnstatusBeslistermijn } from './termijnstatus-beslistermijn.js';

describe('R-027 termijnstatus van de beslistermijn', () => {
  const einde = kalenderdatum('2027-02-22');

  // Concept-case GC-141: de vijf grenzen.
  it.each([
    ['2027-02-16', 'ruim', 6],
    ['2027-02-17', 'let op', 5],
    ['2027-02-21', 'let op', 1],
    ['2027-02-22', 'vandaag', 0],
    ['2027-02-23', 'verstreken', -1],
  ] as const)('GC-141: op peildatum %s is de status %s (%i dagen resterend)', (peildatum, status, resterendeDagen) => {
    expect(bepaalTermijnstatusBeslistermijn(einde, kalenderdatum(peildatum), 5)).toEqual({
      regel: 'R-027',
      status,
      resterendeDagen,
    });
  });

  it('op de dag na de aanvraag is er 13 dagen ruim (GC-142)', () => {
    expect(bepaalTermijnstatusBeslistermijn(einde, kalenderdatum('2027-02-09'), 5)).toEqual({
      regel: 'R-027',
      status: 'ruim',
      resterendeDagen: 13,
    });
  });

  it('de dag na het einde blijft de termijn verstreken, ook lang daarna (GC-152)', () => {
    expect(bepaalTermijnstatusBeslistermijn(einde, kalenderdatum('2027-04-01'), 5).status).toBe('verstreken');
  });
});
