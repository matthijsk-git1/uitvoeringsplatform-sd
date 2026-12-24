import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';

// R-048 Een aanvraag intrekken (docs/context/wmo-aanvraag/regels.md; ADR-0045).
// - B-007, Awb art. 1:3 lid 3 [F]: een aanvraag is een verzoek van een belanghebbende om een besluit te nemen. [P] Laat de aanvrager
//   weten dat hij niet verder wil, dan komt er geen besluit, en dus ook geen bezwaar.
// - [P] Vastgelegd worden alleen de dag en de manier. Geen reden: die is niet nodig (B-020 art. 5 lid 1 onder c).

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

/** De bevestiging aan de aanvrager: de inhoud van het bericht (momentopname, B-007 art. 2:25) en van de brief. */
export interface Intrekkingsbevestiging extends Intrekking {
  /** De dag waarop de consulent het vastlegde. */
  readonly dagtekening: Kalenderdatum;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  /** Wat er nu gebeurt. */
  readonly gevolg: string;
  /** Wat de aanvrager kan doen als het niet klopt, of als hij later toch ondersteuning wil. */
  readonly daarna: string;
}

export const INTREKKINGSBEVESTIGING_VELDEN = [
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'ingetrokkenOp',
  'weg',
  'gevolg',
  'daarna',
] as const satisfies readonly (keyof Intrekkingsbevestiging)[];

/** [P] De twee zinnen; Matthijs stelt ze vast met de pull request. */
const GEVOLG = 'De gemeente stopt met het behandelen van uw aanvraag. U krijgt er geen besluit over.';
const DAARNA =
  'Klopt dit niet? Neem dan contact op met de gemeente. Wilt u later toch ondersteuning, dan kunt u een nieuwe melding doen.';

export function bevestigIntrekking(
  intrekking: Intrekking,
  aanvraag: { readonly aanvraagdatum: Kalenderdatum; readonly voorziening: Voorziening },
  dagtekening: Kalenderdatum,
): Intrekkingsbevestiging {
  const { id, naam } = aanvraag.voorziening;
  return {
    dagtekening,
    aanvraagdatum: aanvraag.aanvraagdatum,
    voorziening: { id, naam },
    ingetrokkenOp: intrekking.ingetrokkenOp,
    weg: intrekking.weg,
    gevolg: GEVOLG,
    daarna: DAARNA,
  };
}
