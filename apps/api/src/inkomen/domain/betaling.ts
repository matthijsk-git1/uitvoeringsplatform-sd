import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { eersteWerkdagVanaf } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Rekeningnummer } from './rekeningnummer.js';

// R-069 Een toekenning betalen (docs/context/inkomen/regels.md; ADR-0049). Een bekendgemaakte toekenning geeft precies één betaalopdracht. Zij draagt een
// kopie van het bedrag, de naam en het rekeningnummer, zodat het journaal ook klopt als een herstel het besluit weghaalt. Een derde persoon geeft haar
// vrij, bij elk bedrag [P] (F1). Daarna biedt het betaalproces haar aan het financiële systeem aan. Hoe het verder staat, zegt alleen dat systeem.

/** Wat het financiële systeem kan zeggen over een opdracht die het kent. `uitgevoerd` is er pas na een bevestigde afschrijving (F2). */
export const SYSTEEMSTANDEN = ['aangenomen', 'uitgevoerd', 'geweigerd', 'teruggeboekt'] as const;
export type Systeemstand = (typeof SYSTEEMSTANDEN)[number];

/** `kenmerk bekend` betekent dat er misschien wel is betaald (ADR-0049, aanvulling 2026-12-26). */
export const WEIGERREDENEN = ['rekeningnummer', 'kenmerk bekend', 'anders'] as const;
export type Weigerreden = (typeof WEIGERREDENEN)[number];

/**
 * [A] Zo lang na de uitvoering vraagt het betaalproces nog na of een betaling terugkwam. B-099 noemt dat het kan, geen termijn; een keuze voor de proef.
 */
export const NAVRAGEN_NA_UITVOERING_DAGEN = 30;

/** `klaargezet` tot iemand haar vrijgeeft met het rekeningnummer van nu; `onbekend` na een poging waarvan niemand de uitkomst weet. */
export type Betaalstand = 'klaargezet' | 'vrijgegeven' | 'onbekend' | Systeemstand;

/** Het aanbieden van de opdracht, vastgelegd vóór het gebeurt. */
export interface Betaalpoging {
  readonly nummer: number;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
  /** Het financiële systeem zei bij navragen dat het de opdracht na deze poging niet kent. */
  readonly nietBekend: boolean;
  /** Een mens besloot haar na deze poging nog een keer aan te bieden. */
  readonly opnieuwBesloten: boolean;
}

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
  /** Op volgorde. */
  readonly pogingen: readonly Betaalpoging[];
  /** Het laatste antwoord waaruit blijkt hoe het ermee staat, of null. */
  readonly systeemstand: Systeemstand | null;
  /** Alleen bij `geweigerd`, en alleen als het financiële systeem een reden gaf. */
  readonly weigerreden: Weigerreden | null;
  /** Wanneer het besluit is bekendgemaakt, of null als het besluit er na een herstel niet meer is. */
  readonly bekendgemaaktOp: Kalenderdatum | null;
  /** Wie dit besluit voorbereidde of vaststelde, een rekeningnummer vastlegde of een vervangende opdracht klaarzette. */
  readonly betrokkenen: readonly string[];
}

/**
 * Het kenmerk waaraan het financiële systeem de opdracht herkent: 32 tekens, en B-099 staat er 35 toe [F]. Willekeurig en geen volgend nummer: een reeks
 * begint na verlies van de database weer lager, en geeft dan een kenmerk uit dat het financiële systeem al kent (ADR-0049).
 */
export const betaalkenmerk = (uuid: string): string => uuid.replaceAll('-', '').toLowerCase();

export function betaalstandVan({
  vrijgegeven,
  pogingen,
  systeemstand,
}: Pick<Betaalopdracht, 'vrijgegeven' | 'pogingen' | 'systeemstand'>): Betaalstand {
  if (systeemstand !== null) return systeemstand;
  if (pogingen.length > 0) return 'onbekend';
  return vrijgegeven ? 'vrijgegeven' : 'klaargezet';
}

/**
 * Vanaf welke dag een mens mag besluiten de opdracht nog een keer aan te bieden, of null als dat niet aan de orde is. [P] Op zijn vroegst een werkdag na de
 * poging: "niet bekend" kan ook "nog niet verwerkt" zijn (ADR-0049).
 */
export function opnieuwVanaf(opdracht: Pick<Betaalopdracht, 'pogingen' | 'systeemstand'>): Kalenderdatum | null {
  const laatste = opdracht.pogingen.at(-1);
  if (opdracht.systeemstand !== null || laatste === undefined) return null;
  if (!laatste.nietBekend || laatste.opnieuwBesloten) return null;
  return eersteWerkdagVanaf(plusDagen(dagInNederland(laatste.tijdstip), 1));
}

/**
 * B-007 art. 4:87 [F]: betalen binnen zes weken na de bekendmaking. [P] Zonder verlenging voor een weekend of feestdag: dan is het geld nooit te laat. Null als
 * het besluit er na een herstel niet meer is.
 */
export const betalenUiterlijk = ({ bekendgemaaktOp }: Pick<Betaalopdracht, 'bekendgemaaktOp'>): Kalenderdatum | null =>
  bekendgemaaktOp === null ? null : plusDagen(bekendgemaaktOp, 42);

/** [P] Een week voor het einde van die termijn vraagt een opdracht die nog niet is uitgevoerd aandacht (ADR-0049). */
export function isDringend(opdracht: Betaalopdracht, vandaag: Kalenderdatum): boolean {
  const uiterlijk = betalenUiterlijk(opdracht);
  return uiterlijk !== null && betaalstandVan(opdracht) !== 'uitgevoerd' && vandaag >= plusDagen(uiterlijk, -7);
}

/**
 * Wat er nieuw is als het financiële systeem alle standen van een opdracht noemt. Null als het iets anders zegt dan eerder: dan legt het proces niets vast, en
 * zoekt een mens het uit.
 */
export function vervolgOp<T extends { readonly stand: Systeemstand }>(
  bekend: readonly Systeemstand[],
  gezegd: readonly T[],
): readonly T[] | null {
  return bekend.every((stand, i) => gezegd[i]?.stand === stand) ? gezegd.slice(bekend.length) : null;
}

/** Wat een ander rekeningnummer met de betaling doet: het bij de opdracht zetten die er is, of een vervangende opdracht klaarzetten. */
export type Rekeningvervolg = 'wijzigen' | 'vervangen';

/**
 * Wat de consulent met het rekeningnummer kan doen, bij de laatste opdracht van een aanvraag; null als er niets kan. Vanaf de eerste poging ligt het nummer vast.
 * Een vervangende opdracht kan alleen als het financiële systeem de oude zelf afsloot en er zeker niets is betaald: na een teruggave, of na een weigering om het
 * rekeningnummer terwijl van geen eerdere poging de uitkomst nog open is (ADR-0049, aanvulling 2026-12-26; V-I23, V-I27).
 */
export function rekeningVervolg(
  laatste:
    Pick<Betaalopdracht, 'vrijgegeven' | 'pogingen' | 'systeemstand' | 'weigerreden' | 'bekendgemaaktOp'> | undefined,
): Rekeningvervolg | null {
  if (laatste === undefined) return 'wijzigen';
  // Na een herstel kan het besluit weg zijn; dan is er niets om op te betalen.
  if (laatste.bekendgemaaktOp === null) return null;
  const stand = betaalstandVan(laatste);
  if (stand === 'klaargezet' || stand === 'vrijgegeven') return 'wijzigen';
  if (stand === 'teruggeboekt') return 'vervangen';
  const eerdereZijnBekend = laatste.pogingen.slice(0, -1).every((p) => p.nietBekend);
  return stand === 'geweigerd' && laatste.weigerreden === 'rekeningnummer' && eerdereZijnBekend ? 'vervangen' : null;
}

/** Drie verschillende mensen: voorbereiden, vaststellen en vrijgeven (V-I11). Getoetst op wie het deed, niet op de rol. */
export const redenNietVrijgeven = (
  medewerker: string,
  { betrokkenen }: Pick<Betaalopdracht, 'betrokkenen'>,
): 'eigen zaak' | null => (betrokkenen.includes(medewerker) ? 'eigen zaak' : null);
