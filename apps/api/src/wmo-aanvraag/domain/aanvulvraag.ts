import {
  AANVULTEKST_VELDEN,
  type Aanvultekst,
  type Aanvulverzoek,
  stelAanvultekstOp,
} from '../../afwijzen/domain/aanvulling.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';

// R-090 De vraag aan de cliënt om de aanvraag aan te vullen (docs/context/wmo-aanvraag/regels.md; B-007, Awb art. 4:5 lid 1 [F]): de inhoud van het
// bericht en van de brief.

export interface Aanvulvraag extends Aanvultekst {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
}

export const AANVULVRAAG_VELDEN = [
  ...AANVULTEKST_VELDEN,
  'aanvraagdatum',
  'voorziening',
] as const satisfies readonly (keyof Aanvulvraag)[];

export function stelAanvulvraagOp(
  verzoek: Aanvulverzoek,
  aanvraag: { readonly aanvraagdatum: Kalenderdatum; readonly voorziening: Voorziening },
): Aanvulvraag {
  const { id, naam } = aanvraag.voorziening;
  return { ...stelAanvultekstOp(verzoek), aanvraagdatum: aanvraag.aanvraagdatum, voorziening: { id, naam } };
}
