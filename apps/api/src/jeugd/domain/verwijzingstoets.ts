import { toetsWoonplaats, type Woonplaats, type Woonplaatsfout, type Woonplaatsuitkomst } from './woonplaats.js';

// R-113 De toets van een verwijzing (docs/context/jeugd/regels.md; ADR-0058).
// - B-130 [F]: de gemeente accepteert de verwijzing als toegang; de aanbieder bepaalt inhoud, frequentie en duur, binnen het contract en de verordening.
// - B-024, Jeugdwet art. 2.3 lid 1 [F]: een jeugdige met zijn woonplaats in de gemeente. B-061 OP296 [F]: het verzoek past binnen het contract.
// - Drie vragen, en geen vraag of de hulp nodig of passend is: eigen productregel [P].

/** [P] Een grens tegen misbruik. */
export const TOELICHTING_MAX = 2000;

/** Wat de consulent antwoordde; null zolang hij dat niet deed. De toelichtingen zijn vrije tekst over een kind: nooit loggen, nooit in de audit. */
export interface Verwijzingstoets {
  /** Is er een verwijzing van een arts die mag verwijzen? */
  readonly verwijzing: boolean | null;
  readonly verwijzingToelichting: string | null;
  /** Past het verzoek binnen het contract en de verordening? */
  readonly contract: boolean | null;
  readonly contractToelichting: string | null;
  readonly woonplaatsToelichting: string | null;
}

export const LEGE_VERWIJZINGSTOETS: Verwijzingstoets = {
  verwijzing: null,
  verwijzingToelichting: null,
  contract: null,
  contractToelichting: null,
  woonplaatsToelichting: null,
};

export interface Toetsinvoer {
  /** Leeg als de consulent deze vraag nog niet beantwoordde. */
  readonly woonplaats: { readonly uitkomst: string; readonly grond: string };
  readonly woonplaatsToelichting: string;
  readonly verwijzing: boolean | null;
  readonly verwijzingToelichting: string;
  readonly contract: boolean | null;
  readonly contractToelichting: string;
}

export type Toetsfout = Woonplaatsfout | 'toelichting te lang';

/** De vorm van de toets: onvolledig mag, fout niet. */
export function leesVerwijzingstoets(
  invoer: Toetsinvoer,
):
  | { readonly geldig: true; readonly toets: Verwijzingstoets; readonly woonplaats: Woonplaats | null }
  | { readonly geldig: false; readonly fout: Toetsfout } {
  const toelichtingen = [invoer.woonplaatsToelichting, invoer.verwijzingToelichting, invoer.contractToelichting];
  if (toelichtingen.some((t) => t.trim().length > TOELICHTING_MAX))
    return { geldig: false, fout: 'toelichting te lang' };
  const tekst = (t: string): string | null => t.trim() || null;
  const toets: Verwijzingstoets = {
    verwijzing: invoer.verwijzing,
    verwijzingToelichting: tekst(invoer.verwijzingToelichting),
    contract: invoer.contract,
    contractToelichting: tekst(invoer.contractToelichting),
    woonplaatsToelichting: tekst(invoer.woonplaatsToelichting),
  };
  const { uitkomst, grond } = invoer.woonplaats;
  if (uitkomst === '' && grond === '') return { geldig: true, toets, woonplaats: null };
  const woonplaats = toetsWoonplaats({ uitkomst, grond });
  return woonplaats.geldig ? { geldig: true, toets, woonplaats: woonplaats.woonplaats } : woonplaats;
}

export const TOETSVRAGEN = ['toets woonplaats', 'toets verwijzing', 'toets contract'] as const;
export type Toetsvraag = (typeof TOETSVRAGEN)[number];

/** Welke vragen nog geen antwoord hebben: zonder drie antwoorden is er geen besluit aan te bieden. */
export function onbeantwoord(toets: Verwijzingstoets, woonplaats: Woonplaatsuitkomst | undefined): Toetsvraag[] {
  const antwoorden = [woonplaats, toets.verwijzing ?? undefined, toets.contract ?? undefined];
  return TOETSVRAGEN.filter((_, i) => antwoorden[i] === undefined);
}

export type RedenVerwijzingstoets = 'geen geldige verwijzing' | 'past niet binnen het contract';

/** Waarom er niet kan worden toegekend, of null. De woonplaats toetst R-047 zelf. */
export function toetsHoudtTegen({ verwijzing, contract }: Verwijzingstoets): RedenVerwijzingstoets | null {
  if (verwijzing === false) return 'geen geldige verwijzing';
  return contract === false ? 'past niet binnen het contract' : null;
}
