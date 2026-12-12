import type { Retourbericht, Toewijzingsbericht } from '../domain/toewijzingsbericht.js';

// De poort naar het berichtformaat van de keten (R-031, R-032; ADR-0038, ADR-0039). De applicatielaag kent het
// toewijzingsbericht en het retourbericht in de woorden van het domein; de adapter maakt en leest de XML van iWmo 3.2
// en toetst haar tegen de XSD (B-056).

/** Eén afwijking van het berichtformaat: welk element, en wat er mis is. Nooit de waarde zelf (persoonsgegevens). */
export interface Formaatfout {
  readonly element: string;
  readonly fout: string;
}

/** Het bericht past niet in het formaat van de keten. De melding noemt elementen, geen waarden. */
export class OngeldigBericht extends Error {
  constructor(
    readonly soort: 'toewijzingsbericht' | 'retourbericht',
    readonly fouten: readonly Formaatfout[],
  ) {
    super(`ongeldig ${soort}: ${fouten.map((f) => `${f.element}: ${f.fout}`).join('; ')}`);
    this.name = 'OngeldigBericht';
  }
}

export interface Berichtenformaat {
  /** Het toewijzingsbericht in het formaat van de keten, getoetst; anders `OngeldigBericht`. */
  maakToewijzingsbericht(bericht: Toewijzingsbericht): string;
  /** Leest een retourbericht, na de toets op het formaat; anders `OngeldigBericht`. */
  leesRetourbericht(inhoud: string): Retourbericht;
}
