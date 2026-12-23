import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Wat er bij het intrekken van een aanvraag wordt vastgelegd, voor elk domein gelijk (ADR-0045; R-048 van wmo-aanvraag en R-049 van
// jeugd). [P] Alleen de dag en de manier, zonder reden: die is niet nodig (B-020 art. 5 lid 1 onder c). Wie mag intrekken en wat er
// daarna gebeurt, beslist het domein.

/** Hoe de aanvrager het liet weten. [Q] Of een telefoontje genoeg is: jurist. */
export const INTREKWEGEN = ['brief', 'e-mail', 'telefoon', 'balie'] as const;
export type Intrekweg = (typeof INTREKWEGEN)[number];

export interface Intrekking {
  /** De dag waarop de aanvrager het liet weten. */
  readonly ingetrokkenOp: Kalenderdatum;
  readonly weg: Intrekweg;
}

export type Intrekfout =
  | 'onbekende manier van intrekken'
  | 'dag van intrekken is geen datum'
  | 'dag van intrekken in de toekomst'
  | 'dag van intrekken voor de aanvraag';

function leesDag(waarde: string): Kalenderdatum | undefined {
  try {
    return kalenderdatum(waarde.trim());
  } catch {
    return undefined;
  }
}

export function toetsIntrekking(
  invoer: { readonly dag?: string | undefined; readonly weg?: string | undefined },
  feiten: { readonly aanvraagdatum: Kalenderdatum; readonly vandaag: Kalenderdatum },
): { readonly geldig: true; readonly intrekking: Intrekking } | { readonly geldig: false; readonly fout: Intrekfout } {
  const fout = (f: Intrekfout) => ({ geldig: false, fout: f }) as const;
  const weg = INTREKWEGEN.find((w) => w === invoer.weg);
  if (weg === undefined) return fout('onbekende manier van intrekken');
  const dag = leesDag(invoer.dag ?? '');
  if (dag === undefined) return fout('dag van intrekken is geen datum');
  if (dag > feiten.vandaag) return fout('dag van intrekken in de toekomst');
  if (dag < feiten.aanvraagdatum) return fout('dag van intrekken voor de aanvraag');
  return { geldig: true, intrekking: { ingetrokkenOp: dag, weg } };
}
