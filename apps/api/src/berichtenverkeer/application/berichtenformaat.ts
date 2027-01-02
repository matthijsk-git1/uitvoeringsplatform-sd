import type { Retourbericht } from '../domain/retourbericht.js';

// Wat elk berichtformaat van de keten gemeen heeft (ADR-0044, optie 1A): het retourbericht lezen, en de fout als een bericht niet
// in het formaat past. Wat er in een toewijzingsbericht gaat, verschilt per domein en staat dus bij het domein.

/** Eén afwijking van het berichtformaat: welk element, en wat er mis is. Nooit de waarde zelf (persoonsgegevens). */
export interface Formaatfout {
  readonly element: string;
  readonly fout: string;
}

/** Het bericht past niet in het formaat van de keten. De melding noemt elementen, geen waarden. */
export class OngeldigBericht extends Error {
  constructor(
    readonly soort: 'toewijzingsbericht' | 'retourbericht' | 'verzoek',
    readonly fouten: readonly Formaatfout[],
  ) {
    super(`ongeldig ${soort}: ${fouten.map((f) => `${f.element}: ${f.fout}`).join('; ')}`);
    this.name = 'OngeldigBericht';
  }
}

/** Leest een retourbericht, na de toets op het formaat; anders `OngeldigBericht`. */
export interface Retourlezer {
  leesRetourbericht(inhoud: string): Retourbericht;
}
