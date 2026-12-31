import {
  isReactieOpen,
  type Reactie,
  REACTIETEKST_VELDEN,
  type Reactietekst,
  type Reactieverzoek,
  redenEerstReageren,
  stelReactietekstOp,
} from '../../afwijzen/domain/reactieverzoek.js';
import type { Afwijzingskeuze } from '../../afwijzen/domain/gronden.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bekendmakingskanaal } from './besluit.js';

// R-094 De ouder eerst laten reageren (docs/context/jeugd/regels.md; ADR-0055). Wat voor elk domein gelijk is, staat in
// `afwijzen/domain/reactieverzoek.ts`. Bij Jeugd komt de bevoegdheid erbij (R-039): een brief gaat pas uit als de consulent haar kon openen. [P] Tot
// die dag telt een vraag per post niet, want de ouder kreeg haar niet.

/** De vraag zoals ze in het bericht (momentopname, B-007 art. 2:25) en in de brief staat. */
export interface Jeugdreactievraag extends Reactietekst {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: string;
  readonly kind: string;
}

export const JEUGDREACTIEVRAAG_VELDEN = [
  ...REACTIETEKST_VELDEN,
  'aanvraagdatum',
  'voorziening',
  'kind',
] as const satisfies readonly (keyof Jeugdreactievraag)[];

export const stelJeugdreactievraagOp = (
  verzoek: Reactieverzoek,
  /** De namen zoals ze in de vraag staan. */
  { aanvraagdatum, voorziening, kind }: Pick<Jeugdreactievraag, 'aanvraagdatum' | 'voorziening' | 'kind'>,
): Jeugdreactievraag => ({ ...stelReactietekstOp(verzoek), aanvraagdatum, voorziening, kind });

export interface GesteldeVraag extends Reactieverzoek {
  readonly kanaal: Bekendmakingskanaal;
  readonly reactie: Reactie | null;
  /** Kon de consulent de brief openen, uiterlijk op de laatste dag om te reageren? Via het portaal altijd waar. */
  readonly verstuurd: boolean;
}

export type RedenEerstReageren =
  'reactie nog niet gevraagd' | 'reactiebrief nog niet geopend' | 'reactie afwachten' | null;

/** Waarom een afwijzing nog niet kan worden aangeboden, of null. De laatste vraag telt. */
export function redenEerstLatenReageren(
  afwijzing: Pick<Afwijzingskeuze, 'steuntOpAfwijkendeGegevens'> | null,
  laatste: GesteldeVraag | undefined,
  vandaag: Kalenderdatum,
): RedenEerstReageren {
  if (laatste === undefined || laatste.verstuurd || laatste.reactie !== null) {
    return redenEerstReageren(afwijzing, laatste, vandaag);
  }
  if (afwijzing?.steuntOpAfwijkendeGegevens !== true) return null;
  // Na de laatste dag heeft versturen geen zin meer: dan is er een nieuwe vraag nodig.
  return isReactieOpen(laatste, vandaag) ? 'reactiebrief nog niet geopend' : 'reactie nog niet gevraagd';
}
