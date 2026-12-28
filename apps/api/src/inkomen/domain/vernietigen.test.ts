import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanInkomensdossier, GEEN_CATEGORIE } from './bewaring.js';
import { besluitOverDossier } from './vernietigen.js';
import type { Inkomensoordeel } from './vernietigingslijst.js';

// R-073 Wat het commando met een dossier doet (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27; V-I32).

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
  volgnummer: 2,
  oordeel: 'uitzondering',
  einddatum: kalenderdatum('2037-06-30'),
};
const DICHT = { bewaring: BEWARING, geslotenOp: GESLOTEN };
const VANDAAG = kalenderdatum('2037-03-24');
const weigeren = (reden: string) => ({ besluit: 'weigeren', reden });

describe('het besluit van het commando (R-073)', () => {
  it('vernietigt met een akkoord dat geldt, en noemt welk akkoord dat was', () => {
    expect(besluitOverDossier(DICHT, [AKKOORD], VANDAAG)).toEqual({
      besluit: 'vernietigen',
      bewaring: BEWARING,
      akkoord: AKKOORD,
    });
  });

  it('weigert zonder akkoord, en als er na het akkoord opnieuw is gesloten', () => {
    expect(besluitOverDossier(DICHT, [], VANDAAG)).toEqual(weigeren('geen akkoord'));
    const opnieuw = { ...DICHT, geslotenOp: '2027-03-23T10:00:00.000Z' };
    expect(besluitOverDossier(opnieuw, [AKKOORD], VANDAAG)).toEqual(weigeren('geen akkoord'));
  });

  it('weigert ondanks een akkoord: weer open, termijn verlengd, geen categorie meer, of een terugvordering', () => {
    expect(besluitOverDossier(null, [AKKOORD], VANDAAG)).toEqual(weigeren('niet aan de beurt'));
    const langer = { ...DICHT, bewaring: { ...BEWARING, vroegsteDagVanVernietigen: kalenderdatum('2039-03-22') } };
    expect(besluitOverDossier(langer, [AKKOORD], VANDAAG)).toEqual(weigeren('niet aan de beurt'));
    const zonder = { ...DICHT, bewaring: GEEN_CATEGORIE } as const;
    expect(besluitOverDossier(zonder, [AKKOORD], VANDAAG)).toEqual(weigeren('niet aan de beurt'));
    const vordering = { ...DICHT, bewaring: { ...BEWARING, houdtTegen: 'vordering' } } as const;
    expect(besluitOverDossier(vordering, [AKKOORD], VANDAAG)).toEqual(weigeren('terugvordering'));
  });

  it('slaat over wat niet op de lijst staat en geen akkoord heeft, ook als een uitzondering het akkoord introk', () => {
    expect(besluitOverDossier(null, [], VANDAAG)).toEqual({ besluit: 'overslaan' });
    expect(besluitOverDossier(DICHT, [], kalenderdatum('2037-03-22'))).toEqual({ besluit: 'overslaan' });
    expect(besluitOverDossier(DICHT, [AKKOORD, UITZONDERING], VANDAAG)).toEqual({ besluit: 'overslaan' });
    // Na de einddatum wacht het weer op controle; het oude akkoord telt niet meer.
    expect(besluitOverDossier(DICHT, [AKKOORD, UITZONDERING], kalenderdatum('2037-07-01'))).toEqual(
      weigeren('geen akkoord'),
    );
  });
});
