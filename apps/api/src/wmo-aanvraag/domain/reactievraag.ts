import {
  REACTIETEKST_VELDEN,
  type Reactietekst,
  type Reactieverzoek,
  stelReactietekstOp,
} from '../../afwijzen/domain/reactieverzoek.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';

// R-089 De vraag aan de cliënt om te reageren (docs/context/wmo-aanvraag/regels.md; B-007, Awb art. 4:7 lid 1 [F]): de inhoud van het bericht en van de brief.

export interface Reactievraag extends Reactietekst {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
}

export const REACTIEVRAAG_VELDEN = [
  ...REACTIETEKST_VELDEN,
  'aanvraagdatum',
  'voorziening',
] as const satisfies readonly (keyof Reactievraag)[];

export function stelReactievraagOp(
  verzoek: Reactieverzoek,
  aanvraag: { readonly aanvraagdatum: Kalenderdatum; readonly voorziening: Voorziening },
): Reactievraag {
  const { id, naam } = aanvraag.voorziening;
  return { ...stelReactietekstOp(verzoek), aanvraagdatum: aanvraag.aanvraagdatum, voorziening: { id, naam } };
}
