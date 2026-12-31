import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Jeugdbesluit } from '../domain/besluit.js';
import type { Jeugdintrekkingsbevestiging } from '../domain/intrekking.js';
import type { Jeugdreactievraag } from '../domain/reactievraag.js';
import type { Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';

// R-037, R-043, R-049 en R-094 Een bericht voor een ouder in het portaal (docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-22): een
// momentopname die nooit verandert. Openen vraagt elke keer een verse toets van het gezag.

export const JEUGDBERICHTSOORTEN = [
  'ontvangstbevestiging',
  'besluit',
  'aanvraag ingetrokken',
  'reactie gevraagd',
] as const;
export type Jeugdberichtsoort = (typeof JEUGDBERICHTSOORTEN)[number];

interface Basis {
  /** Willekeurig: het staat in de link van de mail. */
  readonly id: string;
  readonly aanvraag: string;
  /** Voor wie het is: het interne ID van de aanvrager. */
  readonly persoon: string;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

export type Jeugdbericht = Basis &
  (
    | { readonly soort: 'ontvangstbevestiging'; readonly inhoud: Ontvangstbevestiging }
    | { readonly soort: 'besluit'; readonly inhoud: Jeugdbesluit }
    | { readonly soort: 'aanvraag ingetrokken'; readonly inhoud: Jeugdintrekkingsbevestiging }
    | { readonly soort: 'reactie gevraagd'; readonly inhoud: Jeugdreactievraag }
  );

/** De datum die de mail noemt: tot wanneer de gemeente beslist, tot wanneer bezwaar kan, of tot wanneer de ouder kan reageren. Null als de mail er geen noemt. */
export function datumVoorDeMail(bericht: Jeugdbericht): Kalenderdatum | null {
  switch (bericht.soort) {
    case 'ontvangstbevestiging':
      return bericht.inhoud.beslissing.einddatum;
    case 'besluit':
      return bericht.inhoud.bezwaarTot;
    case 'reactie gevraagd':
      return bericht.inhoud.uiterlijk;
    case 'aanvraag ingetrokken':
      return null;
  }
}
