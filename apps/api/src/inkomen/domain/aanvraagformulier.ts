import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Inkomensfeit, VastgelegdFeit } from './inkomensfeit.js';
import { eersteDagVanDeMaand } from './parameters.js';
import type { Leefvorm, Partnerbelet } from './route.js';

// R-060 en R-065 Wat het formulier vraagt, en welke feiten daaruit komen (docs/context/inkomen/regels.md; ADR-0047).
// - B-020 art. 5 lid 1 onder c [F]: niet meer dan nodig. Bij vermogen vraagt het formulier eerst of het boven de grens ligt, en alleen bij ja het
//   bedrag [P] (P1).
// - Het inkomen is netto, met vakantietoeslag, over de kalendermaand vóór de aanvraag [P] (U3). Het feit geldt daarom vanaf het begin van die maand.
// - Met een partner gaan inkomen en vermogen over beiden samen, als één bedrag [P] (R-098; B-073 art. 31, 32 en 34 [F]).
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

/** De partner die bij de aanvraag komt, of waarom die er niet bij staat (R-098). */
export type Partnerkeuze<Gegevens> = ({ readonly soort: 'gegevens' } & Gegevens) | { readonly soort: Partnerbelet };

export type Partnerfout = 'partner past niet bij de leefvorm' | 'partner is de aanvrager';

/** Waarom deze partner niet bij de aanvraag kan, of null. */
export function partnerfout(
  leefvorm: Leefvorm | null,
  partner: Partnerkeuze<{ readonly bsn: string }> | undefined,
  bsnVanDeAanvrager: string,
): Partnerfout | null {
  if (partner === undefined) return null;
  if (leefvorm !== 'met partner') return 'partner past niet bij de leefvorm';
  return partner.soort === 'gegevens' && partner.bsn === bsnVanDeAanvrager ? 'partner is de aanvrager' : null;
}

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

/** Wat de inwoner opgaf; null waar een brief niets over zei (R-097). Zonder `getoondeGrens` is de vraag over het vermogen niet beantwoord. */
export type Opgegeven = { readonly [Veld in keyof Antwoorden]: Antwoorden[Veld] | null };

/** Dezelfde antwoorden als eerder? Voor een herhaling van dezelfde inzending (ADR-0046). */
export const zijnDezelfdeAntwoorden = (a: Opgegeven, b: Antwoorden): boolean =>
  a.leefvorm === b.leefvorm &&
  a.inkomensmaand === b.inkomensmaand &&
  a.maandinkomen === b.maandinkomen &&
  a.getoondeGrens === b.getoondeGrens &&
  a.vermogen === b.vermogen;

/** Wat de inwoner zelf opgaf, in het portaal of op papier: het eerste feit van elke soort dat niet van de gemeente komt. */
export function antwoordenUit(feiten: readonly VastgelegdFeit[]): Opgegeven {
  const eerste = <S extends Inkomensfeit['soort']>(soort: S) =>
    feiten
      .filter((f): f is Extract<VastgelegdFeit, { soort: S }> => f.soort === soort && f.herkomst !== 'medewerker')
      .sort((a, b) => a.volgnummer - b.volgnummer)[0];
  const inkomen = eerste('inkomen');
  const vermogen = eerste('vermogen');
  return {
    leefvorm: eerste('leefvorm')?.leefvorm ?? null,
    inkomensmaand: inkomen?.geldtVanaf ?? null,
    maandinkomen: inkomen?.bedrag ?? null,
    getoondeGrens: vermogen?.getoondeGrens ?? null,
    vermogen: vermogen?.bedrag ?? null,
  };
}
