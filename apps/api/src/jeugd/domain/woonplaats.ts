import type { Afwijzingskeuze, Uitkomst } from '../../afwijzen/domain/gronden.js';
import { pastBijDeWoonplaats } from './afwijzing.js';

// R-047 De woonplaats van het kind (docs/context/jeugd/regels.md).
// - B-024, Jeugdwet art. 2.3 lid 1 [F]: het college treft voorzieningen voor een jeugdige met zijn woonplaats in de gemeente.
// - B-024 art. 1.1, `woonplaats` [F]: het woonadres; bij verblijf het woonadres daarvóór; anders de inschrijving van de moeder
//   bij de geboorte, of waar het kind werkelijk verblijft. Dat is niet altijd het adres in de BRP: een mens beoordeelt het.
// - Vastleggen vóór het besluit, met de grond: eigen productregel [P] (akkoord Matthijs 2026-12-22).

export const WOONPLAATS_UITKOMSTEN = ['in deze gemeente', 'in een andere gemeente'] as const;
export type Woonplaatsuitkomst = (typeof WOONPLAATS_UITKOMSTEN)[number];

/** Waarop het oordeel rust, in de volgorde van de wet. */
export const WOONPLAATS_GRONDEN = [
  'woonadres',
  'woonadres voor het verblijf',
  'inschrijving van de moeder bij de geboorte',
  'werkelijk verblijf',
] as const;
export type Woonplaatsgrond = (typeof WOONPLAATS_GRONDEN)[number];

export interface Woonplaats {
  readonly uitkomst: Woonplaatsuitkomst;
  readonly grond: Woonplaatsgrond;
}

/** De invoerfouten, als vaste waarden (422 met `reden`). */
export type Woonplaatsfout = 'uitkomst ontbreekt' | 'onbekende uitkomst' | 'grond ontbreekt' | 'onbekende grond';

export function toetsWoonplaats(invoer: {
  readonly uitkomst: string;
  readonly grond: string;
}):
  | { readonly geldig: true; readonly woonplaats: Woonplaats }
  | { readonly geldig: false; readonly fout: Woonplaatsfout } {
  const fout = (f: Woonplaatsfout) => ({ geldig: false, fout: f }) as const;
  if (invoer.uitkomst === '') return fout('uitkomst ontbreekt');
  const uitkomst = WOONPLAATS_UITKOMSTEN.find((u) => u === invoer.uitkomst);
  if (uitkomst === undefined) return fout('onbekende uitkomst');
  if (invoer.grond === '') return fout('grond ontbreekt');
  const grond = WOONPLAATS_GRONDEN.find((g) => g === invoer.grond);
  if (grond === undefined) return fout('onbekende grond');
  return { geldig: true, woonplaats: { uitkomst, grond } };
}

export type RedenWoonplaats =
  'woonplaats niet vastgelegd' | 'woonplaats in een andere gemeente' | 'grond past niet bij de woonplaats';

/**
 * Waarom deze gemeente dit niet kan besluiten, of null. De laatste vastlegging telt. Afwijzen kan ook voor een kind uit een andere gemeente, als de
 * gronden dat zeggen (R-093). Bij niet behandelen (R-094) doet de woonplaats er niet toe: de gemeente beslist dan niet over de hulp [P].
 */
export function woonplaatsHoudtTegen(
  laatste: Woonplaatsuitkomst | undefined,
  besluit: {
    readonly uitkomst: Uitkomst;
    readonly afwijzing: Pick<Afwijzingskeuze, 'gronden'> | null;
  } | null = null,
): RedenWoonplaats | null {
  if (besluit?.uitkomst === 'niet behandelen') return null;
  if (laatste === undefined) return 'woonplaats niet vastgelegd';
  if (besluit?.afwijzing) {
    return pastBijDeWoonplaats(besluit.afwijzing, laatste) ? null : 'grond past niet bij de woonplaats';
  }
  return laatste === 'in deze gemeente' ? null : 'woonplaats in een andere gemeente';
}
