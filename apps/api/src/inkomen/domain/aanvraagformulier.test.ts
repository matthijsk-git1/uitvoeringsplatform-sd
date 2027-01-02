import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type Antwoorden,
  antwoordenUit,
  antwoordfout,
  feitenUitHetFormulier,
  inkomensmaand,
  zijnDezelfdeAntwoorden,
} from './aanvraagformulier.js';
import { centen } from './centen.js';
import { type Feitherkomst, geldendFeit } from './inkomensfeit.js';

// R-060 en R-065: Nora uit V-I1 (docs/context/inkomen/wacht-op-plan/). Verzonnen gegevens.
const DAG = kalenderdatum('2027-02-08');
const GRENS = centen(826_500);
const NORA: Antwoorden = {
  leefvorm: 'alleen',
  inkomensmaand: kalenderdatum('2027-01-01'),
  maandinkomen: centen(144_805),
  getoondeGrens: GRENS,
  vermogen: null,
};

const ingevuld = (antwoorden: Antwoorden, herkomst: Feitherkomst = 'inwoner') =>
  feitenUitHetFormulier(antwoorden, DAG).map((feit) => ({
    ...feit,
    herkomst,
    vastgelegdOp: '2027-02-08T09:15:00.000Z',
  }));

describe('het aanvraagformulier (R-060)', () => {
  it.each([
    ['2027-02-08', '2027-01-01'],
    ['2027-01-31', '2026-12-01'],
    ['2027-03-31', '2027-02-01'],
  ])('vraagt op %s het inkomen over de maand van %s', (dag, maand) => {
    expect(inkomensmaand(kalenderdatum(dag))).toBe(maand);
  });

  it('V-I1, punt 6: ligt het vermogen niet boven de grens, dan staat er geen bedrag bij', () => {
    const feiten = feitenUitHetFormulier(NORA, DAG);
    expect(feiten.map((f) => [f.volgnummer, f.soort, f.geldtVanaf, f.bekendOp])).toEqual([
      [1, 'inkomen', '2027-01-01', '2027-02-08'],
      [2, 'vermogen', '2027-02-08', '2027-02-08'],
      [3, 'leefvorm', '2027-02-08', '2027-02-08'],
    ]);
    expect(geldendFeit(feiten, 'vermogen', DAG, DAG)).toMatchObject({ getoondeGrens: 826_500, bedrag: null });
    expect(geldendFeit(feiten, 'inkomen', DAG, DAG)?.bedrag).toBe(144_805);
  });

  it.each<[string, Partial<Antwoorden>, string | null]>([
    ['niet boven de grens', {}, null],
    ['een cent boven de grens', { vermogen: centen(826_501) }, null],
    ['precies de grens', { vermogen: GRENS }, 'vermogen niet boven de grens'],
    [
      'een scherm dat openstond tot in een nieuwe maand',
      { inkomensmaand: kalenderdatum('2026-12-01') },
      'andere maand',
    ],
    ['een andere grens op het scherm', { getoondeGrens: centen(800_000) }, 'grens gewijzigd'],
  ])('%s', (_, over, verwacht) => {
    expect(antwoordfout({ ...NORA, ...over }, DAG, GRENS)).toBe(verwacht);
  });

  it('de antwoorden zijn terug te lezen, ook als er later een feit bij komt', () => {
    const feiten = ingevuld({ ...NORA, vermogen: centen(900_000) });
    const later = ingevuld({ ...NORA, maandinkomen: centen(1) }, 'medewerker').map((f) => ({ ...f, volgnummer: 4 }));
    expect(antwoordenUit([...later, ...feiten])).toEqual({ ...NORA, vermogen: 900_000 });
    expect(zijnDezelfdeAntwoorden(antwoordenUit(ingevuld(NORA)), NORA)).toBe(true);
  });

  it('R-097: uit een brief zijn ook de antwoorden te lezen, en wat ontbreekt is onbekend', () => {
    const [inkomen] = ingevuld(NORA, 'op papier');
    const leeg = {
      leefvorm: null,
      inkomensmaand: null,
      maandinkomen: null,
      getoondeGrens: null,
      vermogen: null,
    };
    expect(antwoordenUit([])).toEqual(leeg);
    expect(antwoordenUit(inkomen ? [inkomen] : [])).toEqual({
      ...leeg,
      inkomensmaand: NORA.inkomensmaand,
      maandinkomen: NORA.maandinkomen,
    });
    // Wat de consulent zelf vastlegde, gaf de inwoner niet op.
    expect(antwoordenUit(ingevuld(NORA, 'medewerker'))).toEqual(leeg);
  });

  it.each<Partial<Antwoorden>>([
    { leefvorm: 'met kind' },
    { maandinkomen: centen(1) },
    { inkomensmaand: kalenderdatum('2026-12-01') },
    { getoondeGrens: centen(1) },
    { vermogen: centen(900_000) },
  ])('een ander antwoord is een andere aanvraag: %j', (over) => {
    expect(zijnDezelfdeAntwoorden({ ...NORA, ...over }, NORA)).toBe(false);
  });
});
