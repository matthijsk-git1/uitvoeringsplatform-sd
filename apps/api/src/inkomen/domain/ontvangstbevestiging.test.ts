import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigOntvangst } from './ontvangstbevestiging.js';

// R-060, R-061 en R-062.
const datumVanOntvangst = kalenderdatum('2027-02-08');

describe('de ontvangstbevestiging', () => {
  it('V-I1, punt 1: noemt de datum van ontvangst en de uiterste beslisdatum', () => {
    expect(bevestigOntvangst({ datumVanOntvangst, buitenDeRoute: [] })).toMatchObject({
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05' },
      behandeling: null,
    });
  });

  it('V-I16, punt 2: buiten de route behandelt een medewerker haar, met dezelfde termijn en zonder de reden', () => {
    const buiten = bevestigOntvangst({ datumVanOntvangst, buitenDeRoute: ['niet alleenstaand'] });
    expect(buiten.behandeling?.uitleg).toContain('medewerker');
    expect(buiten.beslissing.einddatum).toBe('2027-04-05');
    expect(JSON.stringify(buiten)).not.toContain('alleenstaand');
  });
});
