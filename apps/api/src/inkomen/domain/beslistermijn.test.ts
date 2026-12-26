import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel } from '../../kalender/domain/feestdagen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-061 (docs/context/inkomen/regels.md).
describe('de beslistermijn (R-061)', () => {
  it.each([
    ['V-I1', '2027-02-08', '2027-04-05'],
    ['V-I24: de dag van de aanvraag telt, niet die van de melding', '2027-05-10', '2027-07-05'],
    ['V-I25: ook zonder besluit van de Raad', '2027-01-25', '2027-03-22'],
    ['Tweede Paasdag schuift op', '2027-02-01', '2027-03-30'],
  ])('%s: aangevraagd op %s, uiterlijk %s', (_, aangevraagdOp, einddatum) => {
    expect(bepaalBeslistermijn(kalenderdatum(aangevraagdOp), null).einddatum).toBe(einddatum);
  });

  it('noemt de regel en de bronnen', () => {
    expect(bepaalBeslistermijn(kalenderdatum('2027-02-08'), null)).toMatchObject({
      regel: 'R-061',
      bronnen: ['B-091', 'B-007'],
    });
  });

  it('buiten de feestdagentabel een fout, geen gok (ADR-0015)', () => {
    expect(() => bepaalBeslistermijn(kalenderdatum('2028-12-01'), null)).toThrow(BuitenFeestdagentabel);
  });
});
