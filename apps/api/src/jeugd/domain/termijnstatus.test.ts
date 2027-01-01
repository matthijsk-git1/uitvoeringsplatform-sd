import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';
import { lopendeTermijn } from './termijnstatus.js';

// R-038 De termijnstatus van een aanvraag jeugdhulp (docs/context/jeugd/regels.md): dezelfde grenzen als R-002 van wmo-melding.

const einddatum = kalenderdatum('2027-04-05');
const op = (peildatum: string) =>
  lopendeTermijn({ einddatum, staatStil: false, loopt: true }, kalenderdatum(peildatum), []);

describe('lopendeTermijn (R-038)', () => {
  it('GC-253: de grenzen bij 15, 14, 1, 0 en -1 resterende dagen', () => {
    expect(bepaalBeslistermijn(kalenderdatum('2027-02-08')).einddatum).toBe('2027-04-05');
    expect(
      ['2027-03-21', '2027-03-22', '2027-04-04', '2027-04-05', '2027-04-06'].map((dag) => [
        op(dag)?.status,
        op(dag)?.resterendeDagen,
      ]),
    ).toEqual([
      ['ruim', 15],
      ['let op', 14],
      ['let op', 1],
      ['vandaag', 0],
      ['verstreken', -1],
    ]);
  });

  it('loopt er geen termijn, of is de datum onbekend, dan is er geen termijnstatus', () => {
    const peildatum = kalenderdatum('2027-04-06');
    expect(lopendeTermijn({ einddatum, staatStil: false, loopt: false }, peildatum, [])).toBeNull();
    expect(lopendeTermijn({ einddatum: null, staatStil: false, loopt: true }, peildatum, [])).toBeNull();
  });

  it('wacht de gemeente op een aanvulling, dan staat ze stil zonder dagen te noemen (R-094)', () => {
    const stil = { einddatum: null, staatStil: true };
    const peildatum = kalenderdatum('2027-02-16');
    expect(lopendeTermijn({ ...stil, loopt: true }, peildatum, [])).toEqual({
      status: 'staat stil',
      resterendeDagen: null,
    });
    expect(lopendeTermijn({ ...stil, loopt: false }, peildatum, [])).toBeNull();
  });
});
