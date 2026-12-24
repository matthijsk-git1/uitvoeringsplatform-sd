import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Jeugdbesluit } from '../domain/besluit.js';
import type { Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';

// R-037 en R-043 Een bericht voor een ouder in het portaal (docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-22): een
// momentopname die nooit verandert. Openen vraagt elke keer een verse toets van het gezag.

export const JEUGDBERICHTSOORTEN = ['ontvangstbevestiging', 'besluit'] as const;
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
  );

/** De datum die de mail noemt: tot wanneer de gemeente beslist, of tot wanneer bezwaar kan. */
export const datumVoorDeMail = (bericht: Jeugdbericht): Kalenderdatum =>
  bericht.soort === 'besluit' ? bericht.inhoud.bezwaarTot : bericht.inhoud.beslissing.einddatum;
