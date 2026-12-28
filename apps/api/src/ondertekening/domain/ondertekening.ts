import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-074 Wie een besluit ondertekent, per domein, met een ingangsdag (docs/context/wmo-melding/regels.md; ADR-0052; akkoord van Matthijs op
// 2026-12-28). Eigen productregel [P]. Een rij verandert nooit: iets anders is een nieuwe rij, en wat er op een dag geldt, volgt uit de rijen.
// De dag komt binnen als parameter.

/** Wie namens het college ondertekent, en op grond waarvan; null als de gemeente het niet instelde. */
export interface Ondertekening {
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
}

export const GEEN_ONDERTEKENING: Ondertekening = { functie: null, mandaatbesluit: null };

/** Eén vastlegging van een domein. */
export interface Ondertekeningsrij extends Ondertekening {
  /** De volgorde van vastleggen: bij dezelfde ingangsdag telt de hoogste. */
  readonly volgnummer: number;
  readonly geldtVan: Kalenderdatum;
  /** Deze rij haalt weg wat er op die dag zou ingaan. */
  readonly ingetrokken: boolean;
}

/** Wat er per ingangsdag overblijft: de laatste vastlegging van die dag, zonder wat is ingetrokken. De vroegste dag eerst. */
function perDag<T extends Ondertekeningsrij>(rijen: readonly T[]): T[] {
  const laatste = new Map<string, T>();
  for (const rij of [...rijen].sort((a, b) => a.volgnummer - b.volgnummer)) laatste.set(rij.geldtVan, rij);
  return [...laatste.values()]
    .filter((rij) => !rij.ingetrokken)
    .sort((a, b) => (a.geldtVan < b.geldtVan ? -1 : a.geldtVan > b.geldtVan ? 1 : 0));
}

/** De ondertekening die op deze dag geldt. */
export function geldendOp(rijen: readonly Ondertekeningsrij[], dag: Kalenderdatum): Ondertekening {
  const rij = perDag(rijen).findLast((r) => r.geldtVan <= dag);
  return rij === undefined ? GEEN_ONDERTEKENING : { functie: rij.functie, mandaatbesluit: rij.mandaatbesluit };
}

/** Wat er na deze dag nog ingaat, de vroegste eerst. */
export const geplandNa = <T extends Ondertekeningsrij>(rijen: readonly T[], dag: Kalenderdatum): T[] =>
  perDag(rijen).filter((r) => r.geldtVan > dag);

export const isZelfdeOndertekening = (a: Ondertekening, b: Ondertekening): boolean =>
  a.functie === b.functie && a.mandaatbesluit === b.mandaatbesluit;
