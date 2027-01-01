import { describe, expect, it } from 'vitest';
import type { Stilstand } from '../../afwijzen/domain/aanvulling.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn } from './beslistermijn.js';

// R-094 De beslistermijn staat stil zolang de gemeente op een aanvulling wacht (docs/context/jeugd/regels.md; ADR-0055). De dagen zijn die van GC-317. De
// randen staan bij de Wmo (`wmo-aanvraag/domain/stilstand.test.ts`): de telling zelf is gedeeld.
const AANVRAAG = kalenderdatum('2027-02-08');
const stil = (laatsteDag: string | null): Stilstand => ({
  eersteDag: kalenderdatum('2027-02-16'),
  laatsteDag: laatsteDag === null ? null : kalenderdatum(laatsteDag),
});

describe('de beslistermijn na een vraag om aanvulling', () => {
  it('zolang ze stilstaat is er geen uiterste datum, wel uitleg', () => {
    const termijn = bepaalBeslistermijn(AANVRAAG, [], stil(null));
    expect(termijn).toMatchObject({ einddatum: null, verschuiving: null });
    expect(termijn.uitleg).toBe(
      'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 16 februari 2027. De dagen waarop de ' +
        'gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    );
  });

  it('de dagen komen bij de acht weken', () => {
    expect(bepaalBeslistermijn(AANVRAAG, [], stil('2027-03-08'))).toMatchObject({
      einddatum: '2027-04-26',
      uitleg:
        'De gemeente beslist uiterlijk op 26 april 2027: acht weken en 21 dagen na de aanvraag van 8 februari 2027. De 21 dagen tellen erbij, omdat de ' +
        'gemeente zo lang op een aanvulling van de aanvraag wachtte (Algemene wet bestuursrecht, art. 4:13 en 4:15).',
    });
  });
});
