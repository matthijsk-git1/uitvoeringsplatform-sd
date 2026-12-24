import type { Intrekking } from '../../intrekking/domain/intrekking.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';

// R-048 Een aanvraag intrekken (docs/context/wmo-aanvraag/regels.md; ADR-0045).
// - B-007, Awb art. 1:3 lid 3 [F]: een aanvraag is een verzoek van een belanghebbende om een besluit te nemen. [P] Laat de aanvrager
//   weten dat hij niet verder wil, dan komt er geen besluit, en dus ook geen bezwaar.
// - Wat er wordt vastgelegd, is voor elk domein gelijk: `intrekking/domain/intrekking.ts`.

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
