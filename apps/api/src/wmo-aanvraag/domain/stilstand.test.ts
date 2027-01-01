import { describe, expect, it } from 'vitest';
import type { Stilstand } from '../../afwijzen/domain/aanvulling.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-090 De beslistermijn staat stil zolang de gemeente op een aanvulling wacht (docs/context/wmo-aanvraag/regels.md; ADR-0055). De dagen zijn die van
// GC-316. Bij Jeugd: `jeugd/domain/stilstand.test.ts`.
const AANVRAAG = kalenderdatum('2027-02-08');
const periode = (eersteDag: string, laatsteDag: string) => ({
  eersteDag: kalenderdatum(eersteDag),
  laatsteDag: kalenderdatum(laatsteDag),
});
const stil = (eersteDag: string, laatsteDag: string | null): Stilstand => ({
  eersteDag: kalenderdatum(eersteDag),
  laatsteDag: laatsteDag === null ? null : kalenderdatum(laatsteDag),
});

describe('de beslistermijn na een vraag om aanvulling', () => {
  it('zolang ze stilstaat is er geen uiterste datum, wel uitleg', () => {
    const termijn = bepaalBeslistermijn(AANVRAAG, [], stil('2027-02-11', null));
    expect(termijn).toMatchObject({ einddatum: null, verschuiving: null });
    expect(termijn.uitleg).toBe(
      'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 11 februari 2027. De dagen waarop de ' +
        'gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    );
  });

  it('de dagen komen bij de twee weken', () => {
    expect(bepaalBeslistermijn(AANVRAAG, [], stil('2027-02-11', '2027-02-19'))).toMatchObject({
      dagenStilstand: 9,
      einddatum: '2027-03-03',
      uitleg:
        'De gemeente beslist uiterlijk op 3 maart 2027: twee weken en 9 dagen na de aanvraag van 8 februari 2027. De 9 dagen tellen erbij, omdat de ' +
        'gemeente zo lang op een aanvulling van de aanvraag wachtte (Wmo 2015, art. 2.3.5 lid 2; Algemene wet bestuursrecht, art. 4:15).',
    });
    expect(bepaalBeslistermijn(AANVRAAG, [], stil('2027-02-11', '2027-02-24')).einddatum).toBe('2027-03-08');
  });

  it('samen met uitstel telt een dag één keer', () => {
    const termijn = bepaalBeslistermijn(
      AANVRAAG,
      [periode('2027-02-18', '2027-02-26')],
      stil('2027-02-11', '2027-02-19'),
    );
    expect(termijn).toMatchObject({ dagenStilstand: 16, einddatum: '2027-03-10' });
    expect(termijn.uitleg).toContain(
      'omdat er schriftelijk is ingestemd met uitstel en de gemeente op een aanvulling van de aanvraag wachtte',
    );
  });

  it('gevraagd op of na de laatste dag voegt niets toe, en een dag eerder wel', () => {
    for (const laatsteDag of [null, '2027-03-05']) {
      expect(bepaalBeslistermijn(AANVRAAG, [], stil('2027-02-23', laatsteDag))).toEqual(bepaalBeslistermijn(AANVRAAG));
    }
    expect(bepaalBeslistermijn(AANVRAAG, [], stil('2027-02-22', null)).einddatum).toBeNull();
    // Met uitstel ligt de laatste dag later.
    const uitstel = [periode('2027-02-15', '2027-02-21')];
    expect(bepaalBeslistermijn(AANVRAAG, uitstel, stil('2027-02-23', '2027-03-05'))).toMatchObject({
      dagenStilstand: 18,
    });
  });
});
