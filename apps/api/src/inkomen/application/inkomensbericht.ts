import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Aanvulbrief } from '../domain/aanvulbrief.js';
import type { VastgesteldBesluit } from '../domain/inkomensbesluit.js';
import type { Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';

// R-060 en R-063 Een bericht voor de aanvrager in het portaal (docs/context/inkomen/regels.md; ADR-0031): een momentopname die nooit verandert. Alleen
// bij een aanvraag waarvoor de inwoner instemde met berichten via het portaal (B-007 art. 2:8). Hoogstens één per soort bij een aanvraag, en één per besluit.

export const INKOMENSBERICHTSOORTEN = ['ontvangstbevestiging', 'aanvulling gevraagd', 'besluit'] as const;
export type Inkomensberichtsoort = (typeof INKOMENSBERICHTSOORTEN)[number];

export type Berichtinhoud =
  | { readonly soort: 'ontvangstbevestiging'; readonly inhoud: Ontvangstbevestiging }
  | { readonly soort: 'aanvulling gevraagd'; readonly inhoud: Aanvulbrief }
  /** De bekendmaking zelf (B-007 art. 3:41 lid 1). */
  | { readonly soort: 'besluit'; readonly inhoud: Besluitbericht };

export interface Besluitbericht extends VastgesteldBesluit {
  /** Het volgnummer in de reeks bij de aanvraag (ADR-0047). */
  readonly volgnummer: number;
  /** De laatste dag waarop bezwaar kan. */
  readonly bezwaarTot: Kalenderdatum;
}

export type NieuwInkomensbericht = Berichtinhoud & {
  /** Willekeurig: het staat in de link van de mail. */
  readonly id: string;
  readonly aanvraag: string;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
};

export type Inkomensbericht = NieuwInkomensbericht & {
  /** Voor wie het is: het interne ID van wie de aanvraag deed. */
  readonly persoon: string;
};

/** De datum die de mail noemt: tot wanneer de gemeente beslist, of tot en met wanneer de inwoner stukken stuurt of bezwaar maakt. */
export function datumVoorDeMail(bericht: Berichtinhoud): Kalenderdatum {
  switch (bericht.soort) {
    case 'ontvangstbevestiging':
      return bericht.inhoud.beslissing.einddatum;
    case 'aanvulling gevraagd':
      return bericht.inhoud.uiterlijk;
    case 'besluit':
      return bericht.inhoud.bezwaarTot;
  }
}
