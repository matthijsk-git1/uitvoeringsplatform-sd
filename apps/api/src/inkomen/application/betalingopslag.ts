import type { Betaalopdracht, Betaalrekening, Betaalstop, BetalingNaHerstel } from '../domain/betaling.js';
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
  /** Het kenmerk van de opdracht die terugkwam of om het rekeningnummer is geweigerd; null bij de eerste. */
  readonly vervangt: string | null;
  readonly actor: string;
  readonly tijdstip: string;
}

/** Een ander rekeningnummer bij een opdracht die nog niet is aangeboden. */
export interface NieuweBetaalrekening extends Betaalrekening {
  readonly kenmerk: string;
  readonly actor: string;
  readonly tijdstip: string;
}

/** Een rekeningnummer dat een medewerker bij de aanvraag vastlegt. */
export interface NieuweInkomensrekening extends Betaalrekening {
  readonly aanvraag: string;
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

/** Wat een mens na een herstel met het betalen deed. */
export interface Naherstelhandeling {
  readonly stop: string;
  readonly actor: string;
  readonly tijdstip: string;
}

export interface Betalingopslag {
  /** Het rekeningnummer dat nu bij de aanvraag geldt, met zijn volgnummer daar. */
  inkomensrekening(aanvraag: string): Promise<Betaalrekening | undefined>;
  voegInkomensrekeningToe(rekening: NieuweInkomensrekening): Promise<void>;
  /** De lock van het betaalproces op deze opdracht: zolang die er is, biedt het haar niet aan. Altijd na de lock op de aanvraag. */
  vergrendelBetaling(kenmerk: string): Promise<void>;
  voegBetaalopdrachtToe(opdracht: NieuweBetaalopdracht): Promise<void>;
  betaalopdracht(kenmerk: string): Promise<Betaalopdracht | undefined>;
  /** De opdracht van deze aanvraag die niet door een andere is vervangen. */
  laatsteBetaalopdracht(aanvraag: string): Promise<Betaalopdracht | undefined>;
  /** De rekeningnummers waarom het financiële systeem een opdracht van deze aanvraag weigerde. */
  geweigerdeRekeningnummers(aanvraag: string): Promise<readonly Rekeningnummer[]>;
  /** Wat nog niet is uitgevoerd of vervangen, wat het langst geleden is bekendgemaakt bovenaan. */
  openBetaalopdrachten(): Promise<readonly Betaalopdracht[]>;
  voegBetaalrekeningToe(rekening: NieuweBetaalrekening): Promise<void>;
  voegBetaalvrijgaveToe(vrijgave: NieuweBetaalvrijgave): Promise<void>;
  voegBetaalbeslissingToe(beslissing: NieuweBetaalbeslissing): Promise<void>;
  /** Eén tegelijk werkt aan het weer aanzetten. Zonder andere locks erna. */
  vergrendelBetaalstop(): Promise<void>;
  /** De laatste stop die nog openstaat. `journaalBekend` geldt voor alle stops die openstaan. */
  betaalstop(): Promise<Betaalstop | undefined>;
  /** Wat zonder eindstand is, na deze stop is vergeleken, of zonder besluit is; zonder wat is vervangen. */
  betalingenNaHerstel(stop: string): Promise<readonly BetalingNaHerstel[]>;
  voegNagegaanToe(nagegaan: Naherstelhandeling & { readonly kenmerk: string }): Promise<void>;
  /** Sluit elke stop die nog openstaat. */
  hervatBetalen(door: Omit<Naherstelhandeling, 'stop'>): Promise<void>;
}
