import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanInkomensdossier, GEEN_CATEGORIE } from './bewaring.js';
import { type Inkomensoordeel, plaatsVanDossier } from './vernietigingslijst.js';

// R-073 De vernietigingslijst van Inkomen (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27; V-I31).

const GESLOTEN = '2027-03-22T10:00:00.000Z';
const BEWARING: BewaringVanInkomensdossier = {
  categorie: { nummer: '8.1', omschrijving: 'Synthetisch' },
  grondslag: 'Synthetisch',
  termijn: { jaren: 10 },
  vroegsteDagVanVernietigen: kalenderdatum('2037-03-22'),
  houdtTegen: null,
};
const AKKOORD: Inkomensoordeel = {
  volgnummer: 1,
  oordeel: 'akkoord',
  dag: kalenderdatum('2037-03-23'),
  geslotenOp: GESLOTEN,
  einddatum: null,
};
const UITZONDERING: Inkomensoordeel = {
  ...AKKOORD,
  oordeel: 'uitzondering',
  einddatum: kalenderdatum('2037-06-30'),
};
const plaats = (
  dag: string,
  oordelen: readonly Inkomensoordeel[] = [],
  bewaring: BewaringVanInkomensdossier | typeof GEEN_CATEGORIE = BEWARING,
  geslotenOp = GESLOTEN,
) => plaatsVanDossier(bewaring, geslotenOp, oordelen, kalenderdatum(dag));

const wacht = { opDeLijst: true, stand: 'wacht op controle' };
const akkoord = { opDeLijst: true, stand: 'akkoord' };

describe('een dossier op de vernietigingslijst (R-073)', () => {
  it('op de vroegste dag nog niet, de dag erna wel', () => {
    expect(plaats('2037-03-22')).toEqual({ opDeLijst: false, reden: 'termijn loopt nog' });
    expect(plaats('2037-03-23')).toEqual(wacht);
  });

  it('zonder termijn, of met een vordering, nooit', () => {
    expect(plaats('2060-01-01', [], GEEN_CATEGORIE)).toEqual({ opDeLijst: false, reden: 'geen categorie' });
    expect(plaats('2060-01-01', [AKKOORD], { ...BEWARING, houdtTegen: 'vordering' })).toEqual({
      opDeLijst: false,
      reden: 'vordering',
    });
  });

  it('een akkoord geldt voor de sluiting die de teamleider zag', () => {
    expect(plaats('2037-03-23', [AKKOORD])).toEqual(akkoord);
    expect(plaats('2060-01-01', [AKKOORD], BEWARING, '2030-01-01T10:00:00.000Z')).toEqual(wacht);
  });

  it('een akkoord van vóór de termijn voorbij was, telt niet: de gemeente verlengde haar daarna', () => {
    const langer = { ...BEWARING, vroegsteDagVanVernietigen: kalenderdatum('2039-03-22') };
    expect(plaats('2038-01-01', [AKKOORD], langer)).toEqual({ opDeLijst: false, reden: 'termijn loopt nog' });
    expect(plaats('2039-03-23', [AKKOORD], langer)).toEqual(wacht);
    expect(plaats('2039-03-23', [{ ...AKKOORD, dag: kalenderdatum('2039-03-22') }], langer)).toEqual(wacht);
  });

  it('een uitzondering geldt tot en met haar einddatum; daarna wacht het dossier weer op controle', () => {
    expect(plaats('2037-06-30', [UITZONDERING])).toEqual({ opDeLijst: false, reden: 'uitgezonderd' });
    expect(plaats('2037-07-01', [UITZONDERING])).toEqual(wacht);
  });

  it('het laatste oordeel telt, in welke volgorde ze ook staan', () => {
    const later = { ...UITZONDERING, volgnummer: 2 };
    expect(plaats('2037-03-24', [later, AKKOORD])).toEqual({ opDeLijst: false, reden: 'uitgezonderd' });
    // Na de uitzondering herleeft het eerdere akkoord niet.
    expect(plaats('2037-07-01', [AKKOORD, later])).toEqual(wacht);
  });
});
