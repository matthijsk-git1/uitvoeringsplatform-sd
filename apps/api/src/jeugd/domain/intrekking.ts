import type { Intrekking } from '../../intrekking/domain/intrekking.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type RedenBevoegdheid, redenVoorBevoegdheid } from './besluit.js';
import type { Bevoegdheid, Gezagsuitkomst } from './bevoegdheid.js';

// R-049 Een aanvraag jeugdhulp intrekken (docs/context/jeugd/regels.md; ADR-0045, aanvulling Jeugd).
// - B-007, Awb art. 1:3 lid 3 [F]: een aanvraag is een verzoek om een besluit te nemen. [P] Laat de ouder die aanvroeg weten dat hij niet
//   verder wil, dan komt er geen besluit, en dus ook geen bezwaar.
// - B-057, BW art. 1:245 en 1:253i [F]: wie het gezag heeft, vertegenwoordigt het kind; samen, of alleen als er één gezagsouder is.
//   [P] Alleen de ouder die op dit moment als enige het gezag heeft, kan intrekken. [Q] Of een van twee ouders het alleen mag: jurist.
//   Tot er een antwoord is, weigert het systeem.
// - Wat er wordt vastgelegd, is voor elk domein gelijk: `intrekking/domain/intrekking.ts`.

export type RedenNietIntrekken = RedenBevoegdheid | 'andere ouder heeft ook het gezag';

/** Waarom deze ouder de aanvraag nu niet kan intrekken, of null. */
export function redenNietIntrekken(
  bevoegdheid: Pick<Bevoegdheid<Gezagsuitkomst>, 'uitkomst' | 'andereOuderNodig'>,
): RedenNietIntrekken | null {
  const reden = redenVoorBevoegdheid(bevoegdheid.uitkomst);
  if (reden !== null) return reden;
  return bevoegdheid.andereOuderNodig ? 'andere ouder heeft ook het gezag' : null;
}

/** De bevestiging aan de ouder: de inhoud van het bericht (momentopname, B-007 art. 2:25) en van de brief. */
export interface Jeugdintrekkingsbevestiging extends Intrekking {
  /** De dag waarop de consulent het vastlegde. */
  readonly dagtekening: Kalenderdatum;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: string;
  readonly kind: string;
  /** Wat er nu gebeurt. */
  readonly gevolg: string;
  /** Wat de ouder kan doen als het niet klopt, of als hij later toch jeugdhulp wil. */
  readonly daarna: string;
}

export const JEUGDINTREKKINGSBEVESTIGING_VELDEN = [
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'kind',
  'ingetrokkenOp',
  'weg',
  'gevolg',
  'daarna',
] as const satisfies readonly (keyof Jeugdintrekkingsbevestiging)[];

/** [P] De twee zinnen; Matthijs stelt ze vast met de pull request. */
const GEVOLG = 'De gemeente stopt met het behandelen van uw aanvraag. U krijgt er geen besluit over.';
const DAARNA =
  'Klopt dit niet? Neem dan contact op met de gemeente. Wilt u later toch jeugdhulp, dan kunt u opnieuw een aanvraag doen.';

export function bevestigJeugdintrekking(
  { ingetrokkenOp, weg }: Intrekking,
  /** De namen zoals ze in de bevestiging staan. */
  aanvraag: Pick<Jeugdintrekkingsbevestiging, 'aanvraagdatum' | 'voorziening' | 'kind'>,
  dagtekening: Kalenderdatum,
): Jeugdintrekkingsbevestiging {
  const { aanvraagdatum, voorziening, kind } = aanvraag;
  return { dagtekening, aanvraagdatum, voorziening, kind, ingetrokkenOp, weg, gevolg: GEVOLG, daarna: DAARNA };
}
