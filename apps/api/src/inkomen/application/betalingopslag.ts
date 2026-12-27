import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type {
  Betaalafhandeling,
  Betaalopdracht,
  Betaalrekening,
  Betaalstop,
  BetalingNaHerstel,
  GevondenBetaling,
} from '../domain/betaling.js';
import type { Betaalverloop } from '../domain/aansluiting.js';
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

/** De gemeente betaalde een geweigerde opdracht buiten het systeem. */
export interface NieuweBetaalafhandeling extends Betaalafhandeling {
  readonly kenmerk: string;
  readonly actor: string;
}

/** Wat een mens na een herstel met het betalen deed. */
export interface Naherstelhandeling {
  readonly stop: string;
  readonly actor: string;
  readonly tijdstip: string;
}

export interface AanvraagMetRekeningnummer {
  readonly aanvraag: string;
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly rekeningnummer: Rekeningnummer;
}

/** Bij welke aanvraag een gevonden betaling hoort; null als die er niet meer is. */
export interface NieuweGevondenUitkomst extends Omit<Naherstelhandeling, 'stop'> {
  readonly kenmerk: string;
  readonly aanvraag: string | null;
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
  /** Wanneer het betaalproces hoorde dat deze opdracht is uitgevoerd; ISO-tijdstip. */
  uitgevoerdOp(kenmerk: string): Promise<string | undefined>;
  /** De rekeningnummers waarom het financiële systeem een opdracht van deze aanvraag weigerde. */
  geweigerdeRekeningnummers(aanvraag: string): Promise<readonly Rekeningnummer[]>;
  /** Wat nog niet is uitgevoerd, vervangen of buiten het systeem betaald, wat het langst geleden is bekendgemaakt bovenaan. */
  openBetaalopdrachten(): Promise<readonly Betaalopdracht[]>;
  /**
   * Elke opdracht die tussen deze dagen, allebei inbegrepen, is vrijgegeven, een antwoord kreeg of buiten het systeem is betaald. Zonder een opdracht die nooit is
   * aangeboden en waar na een herstel een andere voor in de plaats kwam.
   */
  betaalverlopen(vanaf: Kalenderdatum, totEnMet: Kalenderdatum): Promise<readonly Betaalverloop[]>;
  voegBetaalrekeningToe(rekening: NieuweBetaalrekening): Promise<void>;
  voegBetaalvrijgaveToe(vrijgave: NieuweBetaalvrijgave): Promise<void>;
  voegBetaalbeslissingToe(beslissing: NieuweBetaalbeslissing): Promise<void>;
  voegBetaalafhandelingToe(afhandeling: NieuweBetaalafhandeling): Promise<void>;
  /** Eén tegelijk werkt aan het weer aanzetten. Altijd vóór de lock op een aanvraag. */
  vergrendelBetaalstop(): Promise<void>;
  /** De laatste stop die nog openstaat. `betalingenBekend` geldt voor alle stops die openstaan. */
  betaalstop(): Promise<Betaalstop | undefined>;
  /** Wat zonder eindstand is, na deze stop is vergeleken, of zonder besluit is; zonder wat is vervangen. */
  betalingenNaHerstel(stop: string): Promise<readonly BetalingNaHerstel[]>;
  /** Wat het betaalproces in het financiële systeem vond bij een stop die nog openstaat; de oudste bovenaan. */
  gevondenBetalingen(): Promise<readonly GevondenBetaling[]>;
  /** De aanvragen waar een van deze rekeningnummers bij staat, nu of eerder. */
  aanvragenMetRekeningnummer(nummers: readonly Rekeningnummer[]): Promise<readonly AanvraagMetRekeningnummer[]>;
  /** Het ID van de aanvraag met dit zaaknummer. */
  aanvraagMetZaaknummer(zaaknummer: string): Promise<string | undefined>;
  /** Bij een aanvraag komt de betaling meteen in haar betaaljournaal. Altijd na de lock op de aanvraag. */
  voegUitkomstToe(uitkomst: NieuweGevondenUitkomst): Promise<void>;
  voegNagegaanToe(nagegaan: Naherstelhandeling & { readonly kenmerk: string }): Promise<void>;
  /** Sluit elke stop die nog openstaat. */
  hervatBetalen(door: Omit<Naherstelhandeling, 'stop'>): Promise<void>;
}
