import { describe, expect, it } from 'vitest';
import { type Controlerij, CONTROLES } from '../../controle/domain/controle.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { controlegevolgen, magControleAan, magControleAanzetten } from './controle-wijzigen.js';

// R-078 Wat de beheerder aan een controle mag wijzigen, en wat dat doet. Synthetisch.
const VANDAAG = kalenderdatum('2027-02-15');
const rij = (volgnummer: number, dag: string, aan: boolean): Controlerij => ({
  volgnummer,
  controle: 'toets',
  geldtVan: kalenderdatum(dag),
  aan,
});
const RIJEN = [rij(3, '2027-02-01', false), rij(7, '2027-03-01', true), rij(8, '2027-05-01', false)];

describe('een controle aanzetten (R-078)', () => {
  it.each([
    ['vandaag', '2027-02-15', null],
    ['vóór een dag waarop ze al aangaat', '2027-02-20', null],
    ['op een dag waarop ze al aangaat', '2027-03-01', 'niets veranderd'],
    ['terwijl ze dan al aan staat', '2027-04-01', 'niets veranderd'],
    ['op de dag waarop de leverancier haar uit zou zetten', '2027-05-01', null],
    ['gisteren', '2027-02-14', 'dag in het verleden'],
  ] as const)('%s', (_wat, dag, fout) => {
    expect(magControleAanzetten(RIJEN, 'toets', 8, kalenderdatum(dag), VANDAAG)).toBe(fout);
  });

  it('een controle zonder vastlegging staat al aan', () => {
    for (const controle of CONTROLES) expect(magControleAan([], controle, VANDAAG, VANDAAG)).toBe('niets veranderd');
  });

  it('wie een oudere stand zag, overschrijft niets; wat een ander bij een andere controle deed, telt niet', () => {
    for (const gezien of [0, 7, 9]) {
      expect(magControleAanzetten(RIJEN, 'toets', gezien, VANDAAG, VANDAAG)).toBe('intussen gewijzigd');
    }
    const ander = { ...rij(9, '2027-02-15', false), controle: 'alleen-voor-jezelf' } as const;
    expect(magControleAanzetten([...RIJEN, ander], 'toets', 8, VANDAAG, VANDAAG)).toBeNull();
  });
});

describe('de gevolgen vooraf (R-078)', () => {
  it('bij de toets vervalt wat zonder toets is aangeboden; bij de andere twee vervalt er niets', () => {
    const aangeboden = [
      { metToets: false, aantal: 3 },
      { metToets: true, aantal: 5 },
    ];
    expect(CONTROLES.map((c) => controlegevolgen(c, aangeboden).vervalt)).toEqual([3, 0, 0]);
    expect(controlegevolgen('toets', [])).toEqual({ vervalt: 0 });
  });
});
