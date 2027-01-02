import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Centen, centen } from './centen.js';
import {
  type Briefgegevens,
  feitenUitDeBrief,
  MAX_KANTOOR,
  papierfout,
  vermogensgrensOp,
} from './papieren-aanvraag.js';
import { VERMOGENSGRENS_2027 } from '../application/geheugen-inkomensopslag.testhulp.js';

// R-097 (docs/context/inkomen/regels.md): een aanvraag op papier. Verzonnen gegevens.
const VANDAAG = kalenderdatum('2027-02-10');
const DAG = kalenderdatum('2027-02-08');
const GRENS = centen(826_500);
const LEEG: Briefgegevens = { leefvorm: null, maandinkomen: null, vermogen: null, partnerStemtIn: false };
const KANTOOR = { naam: 'Kantoor Voorbeeld', wilBetaling: false };
const BRIEF = { ontvangenOp: DAG, vermogen: null, kantoor: null };

describe('een aanvraag op papier (R-097)', () => {
  it('V-I39: wat de brief zegt, geldt vanaf de dag van ontvangst, en het inkomen vanaf de maand ervoor', () => {
    const brief: Briefgegevens = {
      leefvorm: 'alleen',
      maandinkomen: centen(144_805),
      vermogen: { getoondeGrens: GRENS, bedrag: null },
      partnerStemtIn: false,
    };
    expect(feitenUitDeBrief(brief, DAG)).toEqual([
      { soort: 'inkomen', bedrag: 144_805, geldtVanaf: '2027-01-01', bekendOp: DAG, volgnummer: 1, vervangt: null },
      {
        soort: 'vermogen',
        getoondeGrens: GRENS,
        bedrag: null,
        geldtVanaf: DAG,
        bekendOp: DAG,
        volgnummer: 2,
        vervangt: null,
      },
      { soort: 'leefvorm', leefvorm: 'alleen', geldtVanaf: DAG, bekendOp: DAG, volgnummer: 3, vervangt: null },
    ]);
  });

  it('wat de brief niet zegt, wordt geen feit; de rest krijgt opvolgende nummers', () => {
    expect(feitenUitDeBrief(LEEG, DAG)).toEqual([]);
    expect(feitenUitDeBrief({ ...LEEG, leefvorm: 'met kind' }, DAG)).toMatchObject([{ volgnummer: 1 }]);
    // Nul euro is een antwoord.
    expect(feitenUitDeBrief({ ...LEEG, maandinkomen: centen(0) }, DAG)).toMatchObject([{ bedrag: 0 }]);
  });

  it.each<[string, Partial<Parameters<typeof papierfout>[0]>, Centen | null, string | null]>([
    ['een lege brief', {}, GRENS, null],
    ['vandaag ontvangen', { ontvangenOp: VANDAAG }, GRENS, null],
    ['morgen ontvangen', { ontvangenOp: kalenderdatum('2027-02-11') }, GRENS, 'datum in de toekomst'],
    ['een dag zonder bekende grens', {}, null, 'geen vermogensgrens bekend'],
    [
      'een andere grens op het scherm',
      { vermogen: { getoondeGrens: centen(800_000), bedrag: null } },
      GRENS,
      'grens gewijzigd',
    ],
    ['precies de grens', { vermogen: { getoondeGrens: GRENS, bedrag: GRENS } }, GRENS, 'vermogen niet boven de grens'],
    ['een cent erboven', { vermogen: { getoondeGrens: GRENS, bedrag: centen(826_501) } }, GRENS, null],
    ['een kantoor', { kantoor: KANTOOR }, GRENS, null],
    ['een kantoor zonder naam', { kantoor: { ...KANTOOR, naam: ' ' } }, GRENS, 'geen naam van het kantoor'],
    ['de langste naam', { kantoor: { ...KANTOOR, naam: 'x'.repeat(MAX_KANTOOR) } }, GRENS, null],
    [
      'een te lange naam',
      { kantoor: { ...KANTOOR, naam: 'x'.repeat(MAX_KANTOOR + 1) } },
      GRENS,
      'naam van het kantoor te lang',
    ],
  ])('%s', (_, anders, grens, verwacht) => {
    expect(papierfout({ ...BRIEF, ...anders }, VANDAAG, grens)).toBe(verwacht);
  });

  it('de grens hoort bij de dag van ontvangst', () => {
    expect(vermogensgrensOp([VERMOGENSGRENS_2027], DAG, 'alleenstaande')).toBe(826_500);
    expect(vermogensgrensOp([VERMOGENSGRENS_2027], DAG, 'gehuwden')).toBeNull();
    expect(vermogensgrensOp([VERMOGENSGRENS_2027], kalenderdatum('2026-12-31'), 'alleenstaande')).toBeNull();
  });
});
