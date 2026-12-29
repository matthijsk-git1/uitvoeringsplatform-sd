import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { lopendeTermijn, termijnNu } from './termijnstatus.js';

// R-061 Hoe dringend het besluit is (docs/context/inkomen/regels.md): dezelfde grenzen als R-002 van wmo-melding.

const einddatum = kalenderdatum('2027-04-05');
const op = (peildatum: string, meer: { staatStil?: boolean; loopt?: boolean } = {}) =>
  lopendeTermijn({ einddatum, staatStil: false, loopt: true, ...meer }, kalenderdatum(peildatum), []);

describe('lopendeTermijn (R-061)', () => {
  it('V-I30: de grenzen bij 15, 14, 1, 0 en -1 resterende dagen', () => {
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

  it('staat de termijn stil of loopt ze niet meer, dan is er geen aantal dagen', () => {
    expect(op('2027-03-22', { staatStil: true })).toBeNull();
    expect(op('2027-04-06', { loopt: false })).toBeNull();
  });

  it('is het besluit bekendgemaakt terwijl de gemeente nog op stukken wachtte, dan staat er niets meer stil', () => {
    const beslissing = { einddatum, uitleg: 'synthetisch', staatStil: true };
    const vandaag = kalenderdatum('2027-03-22');
    expect(termijnNu(beslissing, true, vandaag, [])).toEqual({ beslissing, termijn: null });
    expect(termijnNu(beslissing, false, vandaag, [])).toEqual({
      beslissing: { ...beslissing, staatStil: false },
      termijn: null,
    });
  });
});
