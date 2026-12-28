import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bewaringVanInkomensdossier, type GeslotenInkomensdossier, type Inkomenscategorie } from './bewaring.js';

// R-071 Hoe lang een gesloten dossier blijft (docs/context/inkomen/regels.md; B-052, resultaten 8.1, 8.2 en 8.4.1; V-I15).

const grondslag = 'Selectielijst gemeenten 2020';
const CATEGORIEEN: readonly Inkomenscategorie[] = [
  { nummer: '8.1', omschrijving: 'verstrekt', grondslag, resultaat: 'verstrekt', termijn: { jaren: 10 } },
  { nummer: '8.2', omschrijving: 'geweigerd', grondslag, resultaat: 'afgewezen', termijn: { jaren: 5 } },
  { nummer: '8.4.1', omschrijving: 'afgebroken', grondslag, resultaat: 'afgebroken', termijn: { weken: 6 } },
];
const DOSSIER: GeslotenInkomensdossier = {
  eersteBesluit: 'toekenning',
  teruggevorderd: false,
  geslotenOp: kalenderdatum('2027-03-22'),
  bezwaarTot: kalenderdatum('2027-04-12'),
};
const bewaring = (anders: Partial<GeslotenInkomensdossier> = {}, categorieen = CATEGORIEEN) =>
  bewaringVanInkomensdossier({ ...DOSSIER, ...anders }, categorieen);

describe('de bewaring van een gesloten dossier (R-071)', () => {
  it('V-I15, punt 2: toegekend en gesloten op 2027-03-22 blijft tien jaar', () => {
    expect(bewaring()).toEqual({
      categorie: { nummer: '8.1', omschrijving: 'verstrekt' },
      grondslag,
      termijn: { jaren: 10 },
      vroegsteDagVanVernietigen: '2037-03-22',
      houdtTegen: null,
    });
  });

  it.each([
    ['afwijzing', '8.2', '2032-03-22'],
    ['niet behandelen', '8.4.1', '2027-05-03'],
  ] as const)('na %s geldt %s, tot %s', (eersteBesluit, nummer, dag) => {
    expect(bewaring({ eersteBesluit })).toMatchObject({ categorie: { nummer }, vroegsteDagVanVernietigen: dag });
  });

  it('nooit vóór het einde van de termijn voor bezwaar', () => {
    const { eersteBesluit } = { eersteBesluit: 'niet behandelen' as const };
    const op = (bezwaarTot: string) => bewaring({ eersteBesluit, bezwaarTot: kalenderdatum(bezwaarTot) });
    // Zes weken na het sluiten is 2027-05-03.
    expect(op('2027-05-02')).toMatchObject({ vroegsteDagVanVernietigen: '2027-05-03' });
    expect(op('2027-05-03')).toMatchObject({ vroegsteDagVanVernietigen: '2027-05-04' });
    expect(bewaring({ eersteBesluit, bezwaarTot: null })).toMatchObject({ vroegsteDagVanVernietigen: '2027-05-03' });
  });

  it('V-I15, punt 3: na een terugvordering loopt er misschien nog een vordering, en blijft het dossier', () => {
    expect(bewaring({ teruggevorderd: true })).toMatchObject({
      vroegsteDagVanVernietigen: '2037-03-22',
      houdtTegen: 'vordering',
    });
  });

  it('V-I15, punt 4: zonder rij voor dit resultaat is er geen categorie', () => {
    expect(bewaring({}, [])).toBe('geen categorie');
    expect(bewaring({ eersteBesluit: 'afwijzing' }, CATEGORIEEN.slice(0, 1))).toBe('geen categorie');
  });
});
