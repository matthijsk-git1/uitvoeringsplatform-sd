import {
  AFWIJZINGSGRONDEN,
  type Afwijzingsgrond,
  type Afwijzingsinvoer,
  type Afwijzingskeuze,
  type Gevraagdfout,
  type Grondfout,
  type Grondtekst,
  leesGronden,
  leesKeuze,
  opsomming,
  zelfdeKeuze,
} from '../../afwijzen/domain/gronden.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-088 Een aanvraag afwijzen (docs/context/wmo-aanvraag/regels.md; ADR-0055, optie 1A).
// - B-001, Wmo 2015 art. 2.3.5 lid 1, 3, 4 en 6, en art. 2.3.8 lid 3 [F]: waarop het college een maatwerkvoorziening kan weigeren.
// - B-115, B-116 en B-117 [F]: afwijzen omdat iemand niet meewerkt, hield stand waar de gemeente kon laten zien wat zij vroeg.
// - De vaste lijst, en dat het systeem nooit zelf een afwijzing voorstelt [P]. De consulent kiest en schrijft de motivering.
// Het systeem toetst alleen of een grond bij de voorziening kan en of er is ingevuld wat erbij hoort. Of de grond klopt, beoordeelt het niet.

/**
 * [F] B-056: beschermd wonen (15), opvang (16), spoedopvang (17) en de rest daarvan (18). Daarvoor geldt art. 2.3.5 lid 4 en niet lid 3, en is
 * elke ingezetene van Nederland welkom (lid 1 onder b).
 */
const OPVANG_EN_BESCHERMD_WONEN: readonly string[] = ['15', '16', '17', '18'];

/** Zonder product is de categorie niet bekend [A]: dan geldt de voorziening als een gewone. */
export const isOpvangOfBeschermdWonen = (categorie: string | null): boolean =>
  categorie !== null && OPVANG_EN_BESCHERMD_WONEN.includes(categorie);

/** Wat de consulent bij een afwijzing vastlegt, met wat het systeem erbij zet. */
export interface Afwijzing extends Afwijzingskeuze {
  /** Gaat het om opvang of beschermd wonen? Van het systeem; ligt vast, zodat het artikel in de brief niet verandert als het product verandert. */
  readonly opvang: boolean;
}

export interface Afwijzingsfeiten {
  readonly meldingsdatum: Kalenderdatum;
  readonly vandaag: Kalenderdatum;
  readonly opvang: boolean;
}

export type Afwijzingsfout =
  | Grondfout
  | 'grond kan niet bij opvang of beschermd wonen'
  | Exclude<Gevraagdfout, 'dag van vragen te vroeg'>
  | 'dag van vragen voor de melding';

/** Welke gronden bij deze voorziening kunnen [F]: opvang en beschermd wonen zijn er voor elke ingezetene van Nederland (art. 2.3.5 lid 1 onder b). */
export const mogelijkeGronden = (opvang: boolean): readonly Afwijzingsgrond[] =>
  AFWIJZINGSGRONDEN.filter((grond) => !(opvang && grond === 'andere gemeente'));

/** De vorm; leeg mag, fout niet. Wat bij `werkt niet mee` hoort, telt niet zonder die grond. */
export function toetsAfwijzing(
  invoer: Afwijzingsinvoer,
  { meldingsdatum, vandaag, opvang }: Afwijzingsfeiten,
):
  { readonly geldig: true; readonly afwijzing: Afwijzing } | { readonly geldig: false; readonly fout: Afwijzingsfout } {
  const fout = (f: Afwijzingsfout) => ({ geldig: false, fout: f }) as const;
  const gelezen = leesGronden(invoer.gronden ?? []);
  if ('fout' in gelezen) return fout(gelezen.fout);
  if (!gelezen.gronden.every((grond) => mogelijkeGronden(opvang).includes(grond))) {
    return fout('grond kan niet bij opvang of beschermd wonen');
  }
  const rest = leesKeuze(gelezen.gronden, invoer, { eersteDag: meldingsdatum, vandaag });
  if ('keuze' in rest) return { geldig: true, afwijzing: { ...rest.keuze, opvang } };
  return fout(rest.fout === 'dag van vragen te vroeg' ? 'dag van vragen voor de melding' : rest.fout);
}

export const zelfdeAfwijzing = (a: Afwijzing | null, b: Afwijzing | null): boolean =>
  a === null || b === null ? a === b : zelfdeKeuze(a, b) && a.opvang === b.opvang;

/** Het artikel in de Wmo 2015 bij een grond (B-001 [F]). */
export function artikelBij(grond: Afwijzingsgrond, opvang: boolean): string {
  switch (grond) {
    case 'eigen mogelijkheden':
      return opvang ? 'art. 2.3.5 lid 4' : 'art. 2.3.5 lid 3';
    case 'andere wet':
      return 'art. 2.3.5 lid 6';
    case 'andere gemeente':
      return 'art. 2.3.5 lid 1 onder a';
    case 'werkt niet mee':
      return 'art. 2.3.8 lid 3';
  }
}

function uitlegBij(grond: Afwijzingsgrond, { gevraagdOp }: Afwijzing): string {
  switch (grond) {
    case 'eigen mogelijkheden':
      return 'U kunt dit oplossen zonder deze ondersteuning: zelf, met hulp van mensen om u heen of met een voorziening die voor iedereen is.';
    case 'andere wet':
      return 'U kunt hiervoor zorg krijgen uit de Wet langdurige zorg.';
    case 'andere gemeente':
      return 'U woont in een andere gemeente. Die gemeente beslist over uw ondersteuning.';
    case 'werkt niet mee':
      return (
        'Wij konden niet vaststellen of u recht heeft op ondersteuning, omdat u niet meewerkte aan het onderzoek. ' +
        `Wij vroegen u hierom op ${opsomming(gevraagdOp.map(formatteerLang))}.`
      );
  }
}

export const grondenInHetBesluit = (afwijzing: Afwijzing): Grondtekst[] =>
  afwijzing.gronden.map((grond) => ({
    grond,
    artikel: artikelBij(grond, afwijzing.opvang),
    uitleg: uitlegBij(grond, afwijzing),
  }));

/** Het wettelijk voorschrift bij een afwijzing (B-007 art. 3:47 lid 1): de artikelen van de gekozen gronden. */
export const voorschriftBijAfwijzing = ({ gronden, opvang }: Pick<Afwijzing, 'gronden' | 'opvang'>): string =>
  gronden.length === 0
    ? 'Wmo 2015, art. 2.3.5'
    : `Wmo 2015, ${opsomming(gronden.map((grond) => artikelBij(grond, opvang)))}`;
