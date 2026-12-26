import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';

// R-060 Een bericht voor de aanvrager in het portaal (docs/context/inkomen/regels.md; ADR-0031): een momentopname die nooit verandert. Alleen bij een
// aanvraag waarvoor de inwoner instemde met berichten via het portaal (B-007 art. 2:8).

export const INKOMENSBERICHTSOORTEN = ['ontvangstbevestiging'] as const;
export type Inkomensberichtsoort = (typeof INKOMENSBERICHTSOORTEN)[number];

export interface NieuwInkomensbericht {
  /** Willekeurig: het staat in de link van de mail. */
  readonly id: string;
  readonly aanvraag: string;
  readonly soort: Inkomensberichtsoort;
  readonly inhoud: Ontvangstbevestiging;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

export interface Inkomensbericht extends NieuwInkomensbericht {
  /** Voor wie het is: het interne ID van wie de aanvraag deed. */
  readonly persoon: string;
}

/** De datum die de mail noemt: tot wanneer de gemeente beslist. */
export const datumVoorDeMail = ({ inhoud }: NieuwInkomensbericht): Kalenderdatum => inhoud.beslissing.einddatum;
