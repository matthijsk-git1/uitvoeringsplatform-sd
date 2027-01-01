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
} from '../../afwijzen/domain/gronden.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Woonplaatsuitkomst } from './woonplaats.js';

// R-093 Een aanvraag jeugdhulp afwijzen (docs/context/jeugd/regels.md; ADR-0055, optie 1A). De vaste lijst en wat er bij elk domein gelijk is, staan
// in `afwijzen/domain/gronden.ts`.
// - B-024, Jeugdwet art. 2.3 lid 1, art. 1.2 lid 1 en art. 8.1.2 lid 3 [F]: waarop het college een voorziening kan weigeren.
// - B-024 art. 2.9 en B-065 [F]: wat eigen mogelijkheden zijn, werkt de verordening uit. [P] Daarom kan die grond alleen als de gemeente het artikel
//   uit haar verordening invulde. Of de verordening genoeg uitwerkt, toetst het systeem niet.

export type Jeugdafwijzingsfout =
  | Grondfout
  | Exclude<Gevraagdfout, 'dag van vragen te vroeg'>
  | 'dag van vragen voor de aanvraag'
  | 'artikel verordening ontbreekt';

/** Het artikel uit de verordening van de gemeente (R-093), of null als ze het niet invulde. */
export type Verordeningsartikel = string | null;

export const steuntOpDeVerordening = ({ gronden }: Pick<Afwijzingskeuze, 'gronden'>): boolean =>
  gronden.includes('eigen mogelijkheden');

export const mogelijkeGronden = (artikel: Verordeningsartikel): readonly Afwijzingsgrond[] =>
  AFWIJZINGSGRONDEN.filter((grond) => artikel !== null || grond !== 'eigen mogelijkheden');

/** De vorm; leeg mag, fout niet. */
export function toetsJeugdafwijzing(
  invoer: Afwijzingsinvoer,
  feiten: {
    readonly aanvraagdatum: Kalenderdatum;
    readonly vandaag: Kalenderdatum;
    readonly artikelVerordening: Verordeningsartikel;
  },
):
  | { readonly geldig: true; readonly afwijzing: Afwijzingskeuze }
  | { readonly geldig: false; readonly fout: Jeugdafwijzingsfout } {
  const fout = (f: Jeugdafwijzingsfout) => ({ geldig: false, fout: f }) as const;
  const gelezen = leesGronden(invoer.gronden ?? []);
  if ('fout' in gelezen) return fout(gelezen.fout);
  if (steuntOpDeVerordening(gelezen) && feiten.artikelVerordening === null) {
    return fout('artikel verordening ontbreekt');
  }
  const rest = leesKeuze(gelezen.gronden, invoer, { eersteDag: feiten.aanvraagdatum, vandaag: feiten.vandaag });
  if ('keuze' in rest) return { geldig: true, afwijzing: rest.keuze };
  return fout(rest.fout === 'dag van vragen te vroeg' ? 'dag van vragen voor de aanvraag' : rest.fout);
}

/** Alleen als het gezin niet meewerkt, is de behoefte niet vast te stellen, en mag de beoordeling onvolledig zijn. */
export const magZonderVolledigeBeoordeling = (afwijzing: Pick<Afwijzingskeuze, 'gronden'> | null): boolean =>
  afwijzing?.gronden.includes('werkt niet mee') ?? false;

/**
 * Woont het kind in een andere gemeente, dan hoort `andere gemeente` bij de gronden, en anders niet (R-047; GC-311). Zonder gronden is er nog niets
 * om te vergelijken.
 */
export function pastBijDeWoonplaats(
  { gronden }: Pick<Afwijzingskeuze, 'gronden'>,
  woonplaats: Woonplaatsuitkomst,
): boolean {
  return gronden.length === 0 || gronden.includes('andere gemeente') === (woonplaats === 'in een andere gemeente');
}

/** Het artikel in de Jeugdwet bij een grond (B-024 [F]). */
export function artikelBij(grond: Afwijzingsgrond): string {
  switch (grond) {
    case 'eigen mogelijkheden':
    case 'andere gemeente':
      return 'art. 2.3 lid 1';
    case 'andere wet':
      return 'art. 1.2 lid 1';
    case 'werkt niet mee':
      return 'art. 8.1.2 lid 3';
  }
}

function uitlegBij(grond: Afwijzingsgrond, { gevraagdOp }: Afwijzingskeuze): string {
  switch (grond) {
    case 'eigen mogelijkheden':
      return 'Uw gezin kan dit oplossen zonder jeugdhulp van de gemeente: zelf, of met hulp van mensen om u heen.';
    case 'andere wet':
      return 'Uw kind kan hiervoor hulp krijgen op grond van een andere wet.';
    case 'andere gemeente':
      return 'Voor jeugdhulp hoort uw kind bij een andere gemeente. Die gemeente beslist over de hulp.';
    case 'werkt niet mee':
      return (
        'Wij konden niet vaststellen of uw kind jeugdhulp nodig heeft, omdat er niet is meegewerkt aan ons onderzoek. ' +
        `Wij vroegen hierom op ${opsomming(gevraagdOp.map(formatteerLang))}.`
      );
  }
}

/** Met het artikel uit de verordening erbij waar de grond daarop steunt. */
const volledigArtikel = (grond: Afwijzingsgrond, artikel: Verordeningsartikel): string =>
  grond === 'eigen mogelijkheden' && artikel !== null ? `${artikelBij(grond)}, en ${artikel}` : artikelBij(grond);

export const grondenInHetBesluit = (afwijzing: Afwijzingskeuze, artikel: Verordeningsartikel): Grondtekst[] =>
  afwijzing.gronden.map((grond) => ({
    grond,
    artikel: volledigArtikel(grond, artikel),
    uitleg: uitlegBij(grond, afwijzing),
  }));

/** Het wettelijk voorschrift bij een afwijzing (B-007 art. 3:47 lid 1): elk artikel één keer. */
export function voorschriftBijAfwijzing(
  { gronden }: Pick<Afwijzingskeuze, 'gronden'>,
  artikel: Verordeningsartikel,
): string {
  if (gronden.length === 0) return 'Jeugdwet, art. 2.3';
  const wet = `Jeugdwet, ${opsomming([...new Set(gronden.map(artikelBij))])}`;
  return steuntOpDeVerordening({ gronden }) && artikel !== null ? `${wet}; ${artikel}` : wet;
}
