import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Systeemstand, Weigerreden } from '../domain/betaling.js';
import type { Centen } from '../domain/centen.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';

// De poort naar het financiële systeem van een gemeente (ADR-0049, optie 1B). In deze PoC is het altijd nagebootst: er gaat niets naar een echt systeem.

export interface AanTeBiedenBetaling {
  readonly kenmerk: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly naam: string;
  readonly bedrag: Centen;
}

/** Eén stand van een opdracht. De reden staat er alleen bij `geweigerd`, en alleen als het systeem er een gaf. */
export interface Systeemantwoord {
  readonly stand: Systeemstand;
  readonly reden: Weigerreden | null;
}

/** Een opdracht zoals het financiële systeem haar ontving, met alle standen tot nu toe. */
export interface OntvangenBetaling extends AanTeBiedenBetaling {
  /** ISO-tijdstip. */
  readonly ontvangenOp: string;
  readonly standen: readonly Systeemantwoord[];
}

export interface FinancieelSysteem {
  /** Alle standen van deze opdracht tot nu toe, op volgorde. Leeg als het systeem haar niet kent. */
  vraagNa(gemeente: GemeenteId, kenmerk: string): Promise<readonly Systeemantwoord[]>;
  /**
   * Elke opdracht van deze gemeente die het systeem sinds dit moment ontving, of ooit als `sinds` null is; elk kenmerk één keer. [Q] F2: of het pakket van een
   * gemeente zo'n lijst kan geven, is niet bekend.
   */
  ontvangenSinds(gemeente: GemeenteId, sinds: string | null): Promise<readonly OntvangenBetaling[]>;
  /** Biedt de opdracht aan. Het antwoord is hetzelfde als van `vraagNa`, direct erna. */
  biedAan(gemeente: GemeenteId, betaling: AanTeBiedenBetaling): Promise<readonly Systeemantwoord[]>;
}

/** Geen antwoord, te laat, of een antwoord dat niet te lezen is. Of een opdracht is aangekomen, weet dan niemand. Zonder tekst uit het antwoord. */
export class GeenAntwoordVanFinancieelSysteem extends Error {
  constructor(waarom: string) {
    super(`Geen antwoord van het financiële systeem: ${waarom}`);
    this.name = 'GeenAntwoordVanFinancieelSysteem';
  }
}
