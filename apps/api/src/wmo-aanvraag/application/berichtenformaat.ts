import { OngeldigBericht, type Retourlezer } from '../../berichtenverkeer/application/berichtenformaat.js';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';

// De poort naar het berichtformaat van de keten (R-031, R-032; ADR-0038, ADR-0039). De applicatielaag kent het
// toewijzingsbericht en het retourbericht in de woorden van het domein; de adapter maakt en leest de XML van iWmo 3.2
// en toetst haar tegen de XSD (B-056). Het lezen van een retourbericht is gedeeld met elk domein (ADR-0044).

export interface Berichtenformaat extends Retourlezer {
  /** Het toewijzingsbericht in het formaat van de keten, getoetst; anders `OngeldigBericht`. */
  maakToewijzingsbericht(bericht: Toewijzingsbericht): string;
}

/** De XML, of undefined als het bericht niet in het formaat past: gegevens uit de BRP kunnen langer zijn (AUD-024). */
export function geldigeXml(
  formaat: Pick<Berichtenformaat, 'maakToewijzingsbericht'>,
  bericht: Toewijzingsbericht,
): string | undefined {
  try {
    return formaat.maakToewijzingsbericht(bericht);
  } catch (fout) {
    if (!(fout instanceof OngeldigBericht)) throw fout;
    return undefined;
  }
}
