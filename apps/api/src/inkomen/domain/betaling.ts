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

/** Wat het navragen van een opdracht na een herstel opleverde. Bij `tegenspraak` zegt het systeem iets dat niet kan volgen op wat het eerder zei. */
export const VERGELIJKUITKOMSTEN = ['gelijk', 'nieuwe stand', 'niet bekend', 'tegenspraak'] as const;
export type Vergelijkuitkomst = (typeof VERGELIJKUITKOMSTEN)[number];

/** `kenmerk bekend` betekent dat er misschien wel is betaald (ADR-0049, aanvulling 2026-12-26). */
export const WEIGERREDENEN = ['rekeningnummer', 'kenmerk bekend', 'anders'] as const;
export type Weigerreden = (typeof WEIGERREDENEN)[number];

/**
 * [A] Zo lang na de uitvoering vraagt het betaalproces nog na of een betaling terugkwam. B-099 noemt dat het kan, geen termijn; een keuze voor de proef.
 */
export const NAVRAGEN_NA_UITVOERING_DAGEN = 30;

/**
 * `klaargezet` tot iemand haar vrijgeeft met het rekeningnummer van nu; `onbekend` na een poging waarvan niemand de uitkomst weet; `buiten het systeem betaald` als het
 * financiële systeem haar weigerde, en een mens vastlegde dat de inwoner zijn geld toch kreeg.
 */
export type Betaalstand = 'klaargezet' | 'vrijgegeven' | 'onbekend' | 'buiten het systeem betaald' | Systeemstand;

/** Heeft de inwoner zijn geld? */
export const isBetaald = (stand: Betaalstand): boolean =>
  stand === 'uitgevoerd' || stand === 'buiten het systeem betaald';

/** De gemeente betaalde buiten het systeem (F8). Een verklaring van een mens, zonder bewijs uit het financiële systeem. */
export interface Betaalafhandeling {
  readonly betaaldOp: Kalenderdatum;
  /** Hoe het is gegaan; vrije tekst over een inwoner. Nooit loggen, nooit in de audit. */
  readonly toelichting: string;
  /** Wanneer het is vastgelegd; ISO-tijdstip. */
  readonly tijdstip: string;
}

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
  /** Alleen bij `geweigerd`, en alleen als een mens vastlegde dat er buiten het systeem is betaald. */
  readonly afhandeling: Betaalafhandeling | null;
  /** Ze hoort bij het besluit van nu. Onwaar als dat er na een herstel niet meer is, of daarna opnieuw is genomen. */
  readonly bijBesluit: boolean;
  /** Ze hoort daar niet bij, en het geld kan wel bij de inwoner zijn. */
  readonly zonderBesluit: boolean;
  /** Er is een andere betaling zonder besluit naar hetzelfde rekeningnummer: misschien is dit al betaald. */
  readonly eerderBetaald: boolean;
  /** Wanneer het besluit is bekendgemaakt, of null als het besluit er na een herstel niet meer is. */
  readonly bekendgemaaktOp: Kalenderdatum | null;
  /** Wie dit besluit voorbereidde of vaststelde, een rekeningnummer vastlegde of een vervangende opdracht klaarzette. */
  readonly betrokkenen: readonly string[];
}

/** Een opdracht zoals ze na een herstel op de lijst staat: zonder eindstand, vergeleken, of zonder besluit. */
export interface BetalingNaHerstel {
  readonly opdracht: Betaalopdracht;
  /** Wat het navragen na deze stop opleverde; null als dat nog niet is gebeurd. */
  readonly vergelijking: Vergelijkuitkomst | null;
  /** Een mens keek naar deze betaling zonder besluit. */
  readonly nagegaan: boolean;
}

/** Een opdracht die het financiële systeem na de back-up ontving, en die deze database niet kende (V-I21). */
export interface GevondenBetaling {
  readonly kenmerk: string;
  readonly naam: string;
  readonly rekeningnummer: Rekeningnummer;
  readonly bedrag: Centen;
  /** Wanneer het financiële systeem haar ontving; ISO-tijdstip. */
  readonly ontvangenOp: string;
  /** Hoe het ermee stond toen het betaalproces de lijst las. */
  readonly stand: Systeemstand;
  /** Null zolang niemand zei bij welke aanvraag ze hoort. `aanvraag` is null als die er niet meer is. */
  readonly uitkomst: { readonly aanvraag: string | null } | null;
}

/** Het betalen van een gemeente staat stil sinds een herstel (ADR-0049). */
export interface Betaalstop {
  readonly id: string;
  /** Onwaar als de database de back-up niet kende, en het betaalproces de betalingen van daarna nog niet uit het financiële systeem las. */
  readonly betalingenBekend: boolean;
  /** Het laatste moment dat de back-up kent; null als dat er niet is. */
  readonly sinds: string | null;
  readonly begonnenOp: string;
}

const EINDSTANDEN: readonly (Systeemstand | null)[] = ['uitgevoerd', 'geweigerd', 'teruggeboekt'];
export const nogTeVergelijken = ({ opdracht, vergelijking }: BetalingNaHerstel): boolean =>
  vergelijking === null && !EINDSTANDEN.includes(opdracht.systeemstand);
export const nogNaTeGaan = ({ opdracht, nagegaan }: BetalingNaHerstel): boolean => opdracht.zonderBesluit && !nagegaan;

/** Waarom het betalen na een herstel nog niet aan kan, of null. De database toetst dit ook (migraties 0105 en 0106). */
export function redenNietHervatten(
  { betalingenBekend }: Betaalstop,
  betalingen: readonly BetalingNaHerstel[],
  gevonden: readonly GevondenBetaling[],
): 'betalingen niet bekend' | 'betalingen nog koppelen' | 'nog niet vergeleken' | 'betalingen nog nagaan' | null {
  if (!betalingenBekend) return 'betalingen niet bekend';
  if (gevonden.some(({ uitkomst }) => uitkomst === null)) return 'betalingen nog koppelen';
  if (betalingen.some(nogTeVergelijken)) return 'nog niet vergeleken';
  return betalingen.some(nogNaTeGaan) ? 'betalingen nog nagaan' : null;
}

/**
 * Waarom een gevonden betaling nu niet bij een aanvraag kan, of null. `eerder` is de laatste opdracht van die aanvraag. De gevonden betaling komt daarvoor in de plaats:
 * alleen als er met die zeker niets is betaald. Is ze nooit aangeboden, dan hoort ze bij een besluit dat na het herstel opnieuw is genomen. De database toetst dit ook
 * (migratie 0106).
 */
export function redenNietKoppelen(
  eerder: Pick<Betaalopdracht, 'pogingen' | 'systeemstand' | 'weigerreden' | 'afhandeling'> | undefined,
  vergelijking: Vergelijkuitkomst | null,
): 'nog niet vergeleken' | 'heeft al een betaling' | null {
  if (eerder === undefined) return null;
  const { systeemstand, weigerreden, afhandeling } = eerder;
  if (afhandeling !== null) return 'heeft al een betaling';
  if (systeemstand === 'teruggeboekt' || (systeemstand === 'geweigerd' && weigerreden === 'rekeningnummer'))
    return null;
  if (isAangeboden(eerder)) return 'heeft al een betaling';
  return vergelijking === null ? 'nog niet vergeleken' : null;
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
  afhandeling,
}: Pick<Betaalopdracht, 'vrijgegeven' | 'systeemstand'> & {
  readonly pogingen: { readonly length: number };
  readonly afhandeling: object | null;
}): Betaalstand {
  if (afhandeling !== null) return 'buiten het systeem betaald';
  if (systeemstand !== null) return systeemstand;
  if (pogingen.length > 0) return 'onbekend';
  return vrijgegeven ? 'vrijgegeven' : 'klaargezet';
}

/** Ze ging naar het financiële systeem, of dat systeem kent haar. */
export const isAangeboden = ({ pogingen, systeemstand }: Pick<Betaalopdracht, 'pogingen' | 'systeemstand'>): boolean =>
  pogingen.length > 0 || systeemstand !== null;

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
  return uiterlijk !== null && !isBetaald(betaalstandVan(opdracht)) && vandaag >= plusDagen(uiterlijk, -7);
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
    | Pick<
        Betaalopdracht,
        'vrijgegeven' | 'pogingen' | 'systeemstand' | 'weigerreden' | 'afhandeling' | 'bekendgemaaktOp'
      >
    | undefined,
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

/**
 * Kan een mens vastleggen dat er buiten het systeem is betaald? Alleen als het financiële systeem haar weigerde en er geen vervangende opdracht kan komen, want die gaat
 * voor (F8, ADR-0049, aanvulling 2026-12-27; V-I29).
 */
export const afTeHandelen = (opdracht: Betaalopdracht): boolean =>
  opdracht.bekendgemaaktOp !== null &&
  betaalstandVan(opdracht) === 'geweigerd' &&
  rekeningVervolg(opdracht) !== 'vervangen';

/** De dag waarop er buiten het systeem is betaald: niet vóór de bekendmaking van het besluit, en niet na vandaag. */
export function betaaldagfout(
  { bekendgemaaktOp }: Pick<Betaalopdracht, 'bekendgemaaktOp'>,
  betaaldOp: Kalenderdatum,
  vandaag: Kalenderdatum,
): 'datum in de toekomst' | 'betaald vóór het besluit' | null {
  if (betaaldOp > vandaag) return 'datum in de toekomst';
  return bekendgemaaktOp !== null && betaaldOp < bekendgemaaktOp ? 'betaald vóór het besluit' : null;
}

/** Drie verschillende mensen: voorbereiden, vaststellen en vrijgeven (V-I11). Getoetst op wie het deed, niet op de rol. */
export const redenNietVrijgeven = (
  medewerker: string,
  { betrokkenen }: Pick<Betaalopdracht, 'betrokkenen'>,
): 'eigen zaak' | null => (betrokkenen.includes(medewerker) ? 'eigen zaak' : null);
