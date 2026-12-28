import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { Jeugddocumentsoort } from '../domain/document.js';

// Een document bij een aanvraag jeugdhulp (R-042), zoals beide poorten van Jeugd het teruggeven.

export const JEUGDDOCUMENT = 'jeugddocument';

export interface Jeugddocument {
  readonly id: string;
  readonly aanvraag: string;
  readonly soort: Jeugddocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  readonly sha256: string;
  readonly objectsleutel: string;
  readonly objectversie: string;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
  /** ISO-tijdstip, of null zolang het niet is vrijgegeven. */
  readonly vrijgegevenOp: string | null;
}
