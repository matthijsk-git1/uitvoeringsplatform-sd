import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type {
  Aanbiedertoewijzing,
  BerichtMetVerloop,
  Jeugdproduct,
  Toewijzingstaak,
  Toewijzingsverloop,
} from '../domain/aanbiedertoewijzing.js';

// Poort naar de toewijzing aan de aanbieder en de uitgaande wachtrij van Jeugd (R-044 en R-045; ADR-0044, optie 2A), voor de
// besluitroute en de consulent. De inhoud van een bericht gaat er alleen in: lezen doet alleen de verzender.

export type Berichtaanleiding = 'bekendmaking' | 'opnieuw versturen';

/** Eén bericht zoals de consulent het mag zien: zonder de inhoud. */
export interface Toewijzingsberichtrij extends BerichtMetVerloop {
  readonly aanleiding: Berichtaanleiding;
  /** ISO-tijdstip. */
  readonly gemaaktOp: string;
}

export interface VastgelegdeToewijzing extends Toewijzingsverloop<Toewijzingsberichtrij> {
  readonly toewijzing: Aanbiedertoewijzing;
  readonly naamAanbieder: string;
}

export interface NieuwUitgaandBericht {
  readonly id: string;
  readonly toewijzing: string;
  readonly identificatie: string;
  /** JJJJ-MM-DD */
  readonly dagtekening: string;
  readonly aanleiding: Berichtaanleiding;
  /** De XML. Bevat persoonsgegevens: nooit loggen. */
  readonly inhoud: string;
  /** ISO-tijdstip. */
  readonly gemaaktOp: string;
}

export interface IngesteldJeugdproduct extends Jeugdproduct {
  /** Niet null: het product gaat pas op deze dag in, en op de gevraagde dag geldt er nog niets. */
  readonly eersteDag: Kalenderdatum | null;
  /** De vroegste laatste dag van het product en de aanbieder; null zonder einde. */
  readonly laatsteDag: Kalenderdatum | null;
}

export interface Aanbiedertoewijzingsopslag {
  /** De synthetische gemeentecode, of null als die niet is ingesteld. */
  gemeentecode(): Promise<string | null>;
  /** Wat de gemeente bij deze voorziening en deze aanbieder vastlegde voor hulp die op deze dag ingaat; null is vandaag (R-075 van wmo-melding). */
  jeugdproduct(
    voorziening: string,
    aanbieder: string,
    ingangsdatum: Kalenderdatum | null,
  ): Promise<IngesteldJeugdproduct | undefined>;
  agbCodeVan(aanbieder: string): Promise<string | undefined>;
  /** Het BSN van een persoon, alleen voor het bericht. */
  bsnVan(persoon: string): Promise<string | null>;
  volgendToewijzingsnummer(): Promise<number>;
  volgendeBerichtidentificatie(): Promise<string>;
  aanbiedertoewijzing(aanvraag: string): Promise<VastgelegdeToewijzing | undefined>;
  /**
   * Hetzelfde slot als de verzender bij elke poging neemt, altijd na de lock op de aanvraag. Is hij met dit bericht bezig, dan wacht de
   * consulent; lees daarna opnieuw wat er met het bericht is gebeurd.
   */
  vergrendelUitgaandBericht(bericht: string): Promise<void>;
  voegAanbiedertoewijzingToe(toewijzing: Aanbiedertoewijzing): Promise<void>;
  voegUitgaandBerichtToe(bericht: NieuwUitgaandBericht): Promise<void>;
  voegToewijzingstaakToe(taak: Omit<Toewijzingstaak, 'id'> & { readonly toewijzing: string }): Promise<void>;
}
