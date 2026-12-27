import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Dossierinhoud, sluitenVanaf, watNogOpenstaat } from './dossier.js';

// R-071 van inkomen (docs/context/inkomen/regels.md; V-I15).

const KLAAR: Dossierinhoud = {
  besluiten: [{ bekendgemaakt: true }],
  toegekend: true,
  betaling: 'uitgevoerd',
  mailOpen: false,
  taakOpen: false,
};

describe('wat het sluiten tegenhoudt', () => {
  it('bij een bekendgemaakt besluit en een uitgevoerde betaling niets', () => {
    expect(watNogOpenstaat(KLAAR)).toEqual([]);
    expect(watNogOpenstaat({ ...KLAAR, toegekend: false, betaling: null })).toEqual([]);
    expect(watNogOpenstaat({ ...KLAAR, betaling: 'buiten het systeem betaald' })).toEqual([]);
  });

  it.each([
    [{ besluiten: [] }, 'besluit niet bekendgemaakt'],
    [{ besluiten: [{ bekendgemaakt: true }, { bekendgemaakt: false }] }, 'besluit niet bekendgemaakt'],
    [{ betaling: null }, 'betaling niet uitgevoerd'],
    [{ betaling: 'aangenomen' }, 'betaling niet uitgevoerd'],
    [{ betaling: 'geweigerd' }, 'betaling niet uitgevoerd'],
    [{ betaling: 'teruggeboekt' }, 'betaling niet uitgevoerd'],
    [{ toegekend: false, betaling: 'aangenomen' }, 'betaling niet uitgevoerd'],
    [{ mailOpen: true }, 'mail niet verstuurd'],
    [{ taakOpen: true }, 'open taak'],
  ] as const)('%j geeft precies één punt: %s', (anders, punt) => {
    expect(watNogOpenstaat({ ...KLAAR, ...anders })).toEqual([punt]);
  });
});

describe('wanneer sluiten een taak is', () => {
  it('een maand na de laatste stap, in welke volgorde de stappen ook staan', () => {
    const dagen = ['2027-03-22', '2027-03-01'].map(kalenderdatum);
    expect(sluitenVanaf(dagen)).toBe('2027-04-22');
    expect(sluitenVanaf([...dagen].reverse())).toBe('2027-04-22');
  });

  it('is die dag er in de volgende maand niet, dan de eerste van de maand daarna', () => {
    expect(sluitenVanaf([kalenderdatum('2027-01-31')])).toBe('2027-03-01');
  });

  it('zonder stap is er geen dag', () => {
    expect(sluitenVanaf([])).toBeNull();
  });
});
