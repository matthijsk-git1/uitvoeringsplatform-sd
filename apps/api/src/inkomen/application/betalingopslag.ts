import type { Betaalopdracht } from '../domain/betaling.js';
import type { Centen } from '../domain/centen.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';

// Wat de use cases van het betaaljournaal nodig hebben (R-069, ADR-0049); deel van `Inkomenswerkopslag`. Alleen lezen en toevoegen.

export interface NieuweBetaalopdracht {
  readonly kenmerk: string;
  readonly aanvraag: string;
  /** Het volgnummer van het besluit. */
  readonly besluit: number;
  readonly bedrag: Centen;
  readonly naam: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly actor: string;
  readonly tijdstip: string;
}

export interface NieuweBetaalvrijgave {
  readonly kenmerk: string;
  /** Het volgnummer van de rekening die de uitkeringsadministrateur zag. */
  readonly rekening: number;
  readonly actor: string;
  readonly tijdstip: string;
}

export interface NieuweBetaalbeslissing {
  readonly kenmerk: string;
  /** De poging waarna de opdracht nog een keer mag. */
  readonly poging: number;
  readonly actor: string;
  readonly tijdstip: string;
}

export interface Betalingopslag {
  /** Het rekeningnummer dat nu bij de aanvraag geldt. */
  rekeningnummer(aanvraag: string): Promise<Rekeningnummer | undefined>;
  voegBetaalopdrachtToe(opdracht: NieuweBetaalopdracht): Promise<void>;
  betaalopdracht(kenmerk: string): Promise<Betaalopdracht | undefined>;
  /** Wat nog niet is uitgevoerd, wat het langst geleden is bekendgemaakt bovenaan. */
  openBetaalopdrachten(): Promise<readonly Betaalopdracht[]>;
  voegBetaalvrijgaveToe(vrijgave: NieuweBetaalvrijgave): Promise<void>;
  voegBetaalbeslissingToe(beslissing: NieuweBetaalbeslissing): Promise<void>;
}
