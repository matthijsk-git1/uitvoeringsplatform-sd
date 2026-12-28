import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Inkomensfeit } from './inkomensfeit.js';
import { eersteDagVanDeMaand } from './parameters.js';
import type { Leefvorm } from './route.js';

// R-060 en R-065 Wat het formulier vraagt, en welke feiten daaruit komen (docs/context/inkomen/regels.md; ADR-0047).
// - B-020 art. 5 lid 1 onder c [F]: niet meer dan nodig. Bij vermogen vraagt het formulier eerst of het boven de grens ligt, en alleen bij ja het
//   bedrag [P] (P1).
// - Het inkomen is netto, met vakantietoeslag, over de kalendermaand vóór de aanvraag [P] (U3). Het feit geldt daarom vanaf het begin van die maand.
// - De eigen bijdrage komt niet van de inwoner: de consulent neemt haar over uit het besluit van de Raad.

/** De eerste dag van de maand waarover het formulier het inkomen vraagt. */
export const inkomensmaand = (aangevraagdOp: Kalenderdatum): Kalenderdatum =>
  plusMaanden(eersteDagVanDeMaand(aangevraagdOp), -1);

export interface Antwoorden {
  readonly leefvorm: Leefvorm;
  /** De eerste dag van de maand waarover het scherm het inkomen vroeg. */
  readonly inkomensmaand: Kalenderdatum;
  readonly maandinkomen: Centen;
  /** De grens die op het scherm stond. */
  readonly getoondeGrens: Centen;
  /** Alleen als het vermogen boven de getoonde grens ligt; anders null. */
  readonly vermogen: Centen | null;
}

export type Antwoordfout = 'andere maand' | 'grens gewijzigd' | 'vermogen niet boven de grens';

/**
 * Waarom deze antwoorden niet kunnen, of null. `grens` is de vermogensgrens die op die dag geldt. Bleef het scherm openstaan tot in een nieuwe maand,
 * dan gaat het ingevulde inkomen over de verkeerde maand.
 */
export function antwoordfout(antwoorden: Antwoorden, aangevraagdOp: Kalenderdatum, grens: Centen): Antwoordfout | null {
  if (antwoorden.inkomensmaand !== inkomensmaand(aangevraagdOp)) return 'andere maand';
  if (antwoorden.getoondeGrens !== grens) return 'grens gewijzigd';
  return antwoorden.vermogen !== null && antwoorden.vermogen <= grens ? 'vermogen niet boven de grens' : null;
}

/** De feiten uit het formulier. De gemeente hoort ze op de dag van aanvraag. */
export function feitenUitHetFormulier(
  antwoorden: Antwoorden,
  aangevraagdOp: Kalenderdatum,
): readonly [Inkomensfeit, Inkomensfeit, Inkomensfeit] {
  const bekend = { bekendOp: aangevraagdOp, vervangt: null };
  return [
    {
      soort: 'inkomen',
      bedrag: antwoorden.maandinkomen,
      volgnummer: 1,
      geldtVanaf: antwoorden.inkomensmaand,
      ...bekend,
    },
    {
      soort: 'vermogen',
      getoondeGrens: antwoorden.getoondeGrens,
      bedrag: antwoorden.vermogen,
      volgnummer: 2,
      geldtVanaf: aangevraagdOp,
      ...bekend,
    },
    { soort: 'leefvorm', leefvorm: antwoorden.leefvorm, volgnummer: 3, geldtVanaf: aangevraagdOp, ...bekend },
  ];
}

/** Dezelfde antwoorden als eerder? Voor een herhaling van dezelfde inzending (ADR-0046). */
export const zijnDezelfdeAntwoorden = (a: Antwoorden, b: Antwoorden): boolean =>
  a.leefvorm === b.leefvorm &&
  a.inkomensmaand === b.inkomensmaand &&
  a.maandinkomen === b.maandinkomen &&
  a.getoondeGrens === b.getoondeGrens &&
  a.vermogen === b.vermogen;

/** De antwoorden die de inwoner zelf gaf: het eerste feit van elke soort. */
export function antwoordenUit(feiten: readonly Inkomensfeit[]): Antwoorden {
  const eerste = <S extends Inkomensfeit['soort']>(soort: S) => {
    const [feit] = feiten
      .filter((f): f is Extract<Inkomensfeit, { soort: S }> => f.soort === soort)
      .sort((a, b) => a.volgnummer - b.volgnummer);
    if (feit === undefined) throw new Error(`Bij de aanvraag ontbreekt een feit: ${soort}`);
    return feit;
  };
  const inkomen = eerste('inkomen');
  const vermogen = eerste('vermogen');
  return {
    leefvorm: eerste('leefvorm').leefvorm,
    inkomensmaand: inkomen.geldtVanaf,
    maandinkomen: inkomen.bedrag,
    getoondeGrens: vermogen.getoondeGrens,
    vermogen: vermogen.bedrag,
  };
}
