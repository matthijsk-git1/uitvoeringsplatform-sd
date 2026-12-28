import { kalenderdatum, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-009 Afwezigheid (docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-25; AUD-069, akkoord Matthijs 2026-12-24). Eigen
// productregel [P], geen wettelijke eis.
// - Een periode van en tot en met, in hele dagen. Zonder einddatum duurt ze tot de teamleider haar een einde geeft.
// - Geen reden: die zegt vaak iets over de gezondheid van een collega, en voor het verdelen is ze niet nodig (B-020 art. 5 lid 1 onder c).
// - Twee perioden van dezelfde medewerker vallen niet samen: anders is niet te zien welke periode een einde krijgt.

export interface Periode {
  readonly van: Kalenderdatum;
  /** Null: de einddatum is nog niet bekend. */
  readonly totEnMet: Kalenderdatum | null;
}

export interface Afwezigheid extends Periode {
  readonly medewerker: string;
}

/** De invoerfouten, als vaste waarden (422 met `reden`; ADR-0028, aanvulling 2026-12-04). */
export type Afwezigheidfout =
  | 'medewerker ontbreekt'
  | 'begindatum klopt niet'
  | 'einddatum klopt niet'
  | 'einddatum voor begindatum'
  | 'einddatum is al voorbij'
  | 'valt samen met een andere afwezigheid';

/** Telt de periode op of na deze dag nog mee? */
export function isNietVoorbij({ totEnMet }: Periode, dag: Kalenderdatum): boolean {
  return totEnMet === null || dag <= totEnMet;
}

export function isAfwezigOp(periode: Periode, dag: Kalenderdatum): boolean {
  return periode.van <= dag && isNietVoorbij(periode, dag);
}

const vallenSamen = (a: Periode, b: Periode): boolean =>
  (b.totEnMet === null || a.van <= b.totEnMet) && (a.totEnMet === null || b.van <= a.totEnMet);

function leesDatum(tekst: string): Kalenderdatum | undefined {
  try {
    return kalenderdatum(tekst.trim());
  } catch {
    return undefined;
  }
}

const isLeeg = (tekst: string | null | undefined): boolean => (tekst?.trim() ?? '') === '';

type Toets =
  { readonly geldig: true; readonly periode: Periode } | { readonly geldig: false; readonly fout: Afwezigheidfout };

const fout = (reden: Afwezigheidfout): Toets => ({ geldig: false, fout: reden });

/** Klopt een nieuwe einddatum bij dit begin en bij de andere perioden van dezelfde medewerker? Leeg mag. */
export function toetsEinddatum(
  van: Kalenderdatum,
  einde: string | null | undefined,
  andere: readonly Periode[],
): Toets {
  const totEnMet = isLeeg(einde) ? null : leesDatum(einde ?? '');
  if (totEnMet === undefined) return fout('einddatum klopt niet');
  if (totEnMet !== null && totEnMet < van) return fout('einddatum voor begindatum');
  const periode = { van, totEnMet };
  return andere.some((a) => vallenSamen(a, periode))
    ? fout('valt samen met een andere afwezigheid')
    : { geldig: true, periode };
}

/** Klopt een nieuwe periode? Ze mag in het verleden beginnen, maar niet al voorbij zijn: dan doet ze niets voor het verdelen. */
export function toetsPeriode(
  invoer: { readonly van?: string | undefined; readonly totEnMet?: string | null | undefined },
  andere: readonly Periode[],
  vandaag: Kalenderdatum,
): Toets {
  const van = leesDatum(invoer.van ?? '');
  if (van === undefined) return fout('begindatum klopt niet');
  const toets = toetsEinddatum(van, invoer.totEnMet, andere);
  if (toets.geldig && !isNietVoorbij(toets.periode, vandaag)) return fout('einddatum is al voorbij');
  return toets;
}
