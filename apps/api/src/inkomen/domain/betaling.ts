import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Rekeningnummer } from './rekeningnummer.js';

// R-069 Een toekenning betalen (docs/context/inkomen/regels.md; ADR-0049). Een bekendgemaakte toekenning geeft precies één betaalopdracht. Zij draagt een
// kopie van het bedrag, de naam en het rekeningnummer, zodat het journaal ook klopt als een herstel het besluit weghaalt. Een derde persoon geeft haar
// vrij, bij elk bedrag [P] (F1). Aanbieden aan het financiële systeem komt met het betaalproces (plan, 7b).

/** `klaargezet` tot iemand haar vrijgeeft met het rekeningnummer van nu. De andere standen van R-069 komen met het betaalproces. */
export type Betaalstand = 'klaargezet' | 'vrijgegeven';

/** Een rekeningnummer bij een opdracht. Het hoogste volgnummer telt; een nieuw nummer laat een vrijgave vervallen. */
export interface Betaalrekening {
  readonly volgnummer: number;
  readonly rekeningnummer: Rekeningnummer;
}

export interface Betaalopdracht {
  readonly kenmerk: string;
  readonly aanvraag: string;
  /** Het volgnummer van het besluit. */
  readonly besluit: number;
  readonly bedrag: Centen;
  readonly naam: string;
  readonly rekening: Betaalrekening;
  /** Is er een vrijgave voor deze rekening? */
  readonly vrijgegeven: boolean;
  /** Wanneer het besluit is bekendgemaakt, of null als het besluit er na een herstel niet meer is. */
  readonly bekendgemaaktOp: Kalenderdatum | null;
  /** Wie dit besluit voorbereidde of vaststelde, of een ander rekeningnummer vastlegde. */
  readonly betrokkenen: readonly string[];
}

/**
 * Het kenmerk waaraan het financiële systeem de opdracht herkent: 32 tekens, en B-099 staat er 35 toe [F]. Willekeurig en geen volgend nummer: een reeks
 * begint na verlies van de database weer lager, en geeft dan een kenmerk uit dat het financiële systeem al kent (ADR-0049).
 */
export const betaalkenmerk = (uuid: string): string => uuid.replaceAll('-', '').toLowerCase();

export const betaalstandVan = ({ vrijgegeven }: Pick<Betaalopdracht, 'vrijgegeven'>): Betaalstand =>
  vrijgegeven ? 'vrijgegeven' : 'klaargezet';

/** Drie verschillende mensen: voorbereiden, vaststellen en vrijgeven (V-I11). Getoetst op wie het deed, niet op de rol. */
export const redenNietVrijgeven = (
  medewerker: string,
  { betrokkenen }: Pick<Betaalopdracht, 'betrokkenen'>,
): 'eigen zaak' | null => (betrokkenen.includes(medewerker) ? 'eigen zaak' : null);
