import { vroegsteDagVanVernietigen } from '../../archief/domain/bewaartermijn.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import type { Eerstekern } from './inkomensbesluit.js';

// R-071 Hoe lang een gesloten dossier bijzondere bijstand blijft (docs/context/inkomen/regels.md; ADR-0040, aanvulling 2026-12-27; V-I15). De termijnen komen uit de
// selectielijst (B-052 [F]) en staan per gemeente in `bewaarcategorie`; hier staat er geen. Afgeleid, nooit opgeslagen (ADR-0029).
// - Het eerste besluit bepaalt de categorie; een terugvordering hoort bij de zaak [P] (A2).
// - De termijn begint bij het sluiten [P] (A1), en eindigt nooit voordat de termijn voor bezwaar voorbij is [P] (A4).
// - Na een terugvordering loopt er misschien nog een vordering. Het systeem weet niet of die is betaald, en houdt het vernietigen dus tegen [P].

/** Wat de aanvraag opleverde, zoals de selectielijst het onderscheidt. */
export const INKOMENSRESULTATEN = ['verstrekt', 'afgewezen', 'afgebroken'] as const;
export type Inkomensresultaat = (typeof INKOMENSRESULTATEN)[number];

export type Bewaartermijn = { readonly jaren: number } | { readonly weken: number };

/** Een categorie uit het selectiebesluit van de gemeente, voor Inkomen. */
export interface Inkomenscategorie {
  /** Zoals 8.1. */
  readonly nummer: string;
  readonly omschrijving: string;
  readonly grondslag: string;
  readonly resultaat: Inkomensresultaat;
  readonly termijn: Bewaartermijn;
}

export interface BewaringVanInkomensdossier {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly termijn: Bewaartermijn;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
  /** Waarom het dossier ook na die dag blijft, of null. */
  readonly houdtTegen: 'vordering' | null;
}

/** De gemeente heeft voor dit resultaat van Inkomen geen termijn ingericht. Nooit die van een ander domein. */
export const GEEN_CATEGORIE = 'geen categorie';

const RESULTAAT = {
  toekenning: 'verstrekt',
  afwijzing: 'afgewezen',
  'niet behandelen': 'afgebroken',
} as const satisfies Readonly<Record<Eerstekern['soort'], Inkomensresultaat>>;

export interface GeslotenInkomensdossier {
  readonly eersteBesluit: Eerstekern['soort'];
  /** Heeft de gemeente iets teruggevorderd? */
  readonly teruggevorderd: boolean;
  readonly geslotenOp: Kalenderdatum;
  /** De laatste dag om bezwaar te maken tegen het laatste besluit. */
  readonly bezwaarTot: Kalenderdatum | null;
}

export function bewaringVanInkomensdossier(
  { eersteBesluit, teruggevorderd, geslotenOp, bezwaarTot }: GeslotenInkomensdossier,
  /** Alleen die van Inkomen. */
  categorieen: readonly Inkomenscategorie[],
): BewaringVanInkomensdossier | typeof GEEN_CATEGORIE {
  const categorie = categorieen.find((c) => c.resultaat === RESULTAAT[eersteBesluit]);
  if (categorie === undefined) return GEEN_CATEGORIE;
  const { nummer, omschrijving, grondslag, termijn } = categorie;
  const naTermijn =
    'jaren' in termijn
      ? vroegsteDagVanVernietigen(geslotenOp, termijn.jaren)
      : plusDagen(geslotenOp, 7 * termijn.weken);
  const naBezwaar = bezwaarTot === null ? geslotenOp : plusDagen(bezwaarTot, 1);
  return {
    categorie: { nummer, omschrijving },
    grondslag,
    termijn,
    vroegsteDagVanVernietigen: naTermijn > naBezwaar ? naTermijn : naBezwaar,
    houdtTegen: teruggevorderd ? 'vordering' : null,
  };
}
