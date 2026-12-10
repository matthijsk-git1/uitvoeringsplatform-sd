import type { MeldingGegevens } from './poorten.js';

// Wat de context wmo-melding aanbiedt aan de context wmo-aanvraag (ADR-0037, optie 1A): de melding lezen en
// vergrendelen, de cliënt, de instemming met het portaal, en een bericht voor de cliënt. De aanvraag schrijft nooit
// zelf in de tabellen van de melding; alles loopt via deze poort, binnen de transactie van de aanroeper.
// `rondAf` (de status naar `afgerond` bij het bekendmaken, R-004, R-030) volgt in stap B7.

/**
 * Een bericht voor de cliënt dat de aanvraag laat ontstaan (R-021, R-025): de inhoud is een momentopname die de
 * context wmo-aanvraag maakt. `beslissingTot` is het einde van de beslistermijn uit die momentopname, voor de
 * kennisgeving (migratie 0030).
 */
export interface NieuwAanvraagbericht {
  readonly id: string;
  readonly persoon: string;
  readonly melding: string;
  readonly soort: 'ontvangstbevestiging aanvraag';
  readonly inhoud: unknown;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
  /** JJJJ-MM-DD */
  readonly beslissingTot: string;
}

export interface Meldingpoort {
  /**
   * De eerste stap van elke schrijvende transactie op een melding (ADR-0033): een rij-lock tot het einde van de
   * transactie. Geeft de melding met het tijdstip van de eerste verstrekking van het verslag (R-013), of undefined
   * als de melding er niet is.
   */
  vergrendelMelding(
    id: string,
  ): Promise<(MeldingGegevens & { readonly eersteVerstrekking: string | null }) | undefined>;
  /** De persoon met de rol cliënt bij de melding. */
  cliëntVan(melding: string): Promise<string | undefined>;
  /** Heeft de persoon ingestemd met berichten via het portaal (B-007 art. 2:8)? */
  heeftInstemming(persoon: string): Promise<boolean>;
  voegAanvraagberichtToe(bericht: NieuwAanvraagbericht): Promise<void>;
}
