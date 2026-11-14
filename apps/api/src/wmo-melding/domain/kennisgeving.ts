import { GEEN_VOORKEUR, type Kennisgevingvoorkeur } from './bericht.js';

// R-021 De kennisgeving per e-mail (docs/context/wmo-melding/regels.md; ADR-0031, bouw B3b).
// - Binnen 48 uur nadat een bericht toegankelijk werd een elektronische kennisgeving, tenzij de inwoner liet
//   weten die niet te willen (B-007 art. 2:10 lid 1) [F]. De Algemene termijnenwet geldt niet voor uren
//   (B-006 art. 4 onder a) [F]: de 48 uur lopen door het weekend.
// - [A] 48 uur is verstreken tijd (48 x 3600 seconden), ook bij de overgang van zomer- naar wintertijd.
// - Opnieuw proberen na een mislukte poging: na 5 minuten, zonder maximum, ook na de 48 uur [P] (ADR-0031,
//   aanvulling B3b).
// - De mail bevat geen persoonsgegevens en niets over de zaak (ADR-0031).
// - Na een herstel uit een back-up is de voorkeur niet te vertrouwen: geen mail tot de inwoner de voorkeur
//   opnieuw instelt [P] (ADR-0031, aanvulling 2026-11-14; dreigingsmodel kennisgeving KG9; besluit van de
//   eigenaar 2026-11-13).

export const TERMIJN_UREN = 48;
export const OPNIEUW_NA_MINUTEN = 5;

export const UITKOMSTEN = ['verstuurd', 'mislukt', 'niet verstuurd'] as const;
export type Uitkomst = (typeof UITKOMSTEN)[number];

/** Een vaste code, nooit een foutmelding van de mailserver: die kan het adres bevatten. */
export const REDENEN = ['geen adres', 'afgemeld', 'opnieuw instellen', 'mailserver'] as const;
export type Reden = (typeof REDENEN)[number];

export interface Poging {
  readonly uitkomst: Uitkomst;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

const UUR = 3_600_000;
const MINUUT = 60_000;

/** Uiterlijk dit tijdstip moet de kennisgeving verstuurd zijn (ISO, UTC). */
export function uiterlijk(toegankelijkOp: string): string {
  return new Date(Date.parse(toegankelijkOp) + TERMIJN_UREN * UUR).toISOString();
}

/** Na een verzending of een bewust niet versturen gebeurt er niets meer. */
export function afgerond(pogingen: readonly Poging[]): boolean {
  return pogingen.some((p) => p.uitkomst !== 'mislukt');
}

/**
 * Is de kennisgeving bij een bericht nu aan de beurt? Het bericht moet toegankelijk zijn, er is nog niets
 * afgerond, en de laatste mislukte poging is minstens 5 minuten oud.
 */
export function aanDeBeurt(toegankelijkOp: string, pogingen: readonly Poging[], nu: string): boolean {
  const tijd = Date.parse(nu);
  if (Date.parse(toegankelijkOp) > tijd || afgerond(pogingen)) return false;
  return pogingen.every((p) => Date.parse(p.tijdstip) + OPNIEUW_NA_MINUTEN * MINUUT <= tijd);
}

/** Een mislukte poging van vóór dit tijdstip houdt een nieuwe poging niet meer tegen (voor de wachtrij). */
export function opnieuwAlsMisluktVoor(nu: string): string {
  return new Date(Date.parse(nu) - OPNIEUW_NA_MINUTEN * MINUUT).toISOString();
}

/** Na de 48 uur en nog niet verstuurd (de kennisgever meldt dat in de log). */
export function teLaat(toegankelijkOp: string, nu: string): boolean {
  return Date.parse(nu) > Date.parse(uiterlijk(toegankelijkOp));
}

export type Besluit =
  | { readonly versturen: true; readonly adres: string }
  | { readonly versturen: false; readonly reden: Exclude<Reden, 'mailserver'> };

/**
 * Wat er met de kennisgeving gebeurt, op grond van de laatste voorkeur van de inwoner. Zonder voorkeur geldt
 * de wettelijke standaard (wel een kennisgeving), die zonder adres niet te versturen is. `opnieuwInstellen`:
 * na een herstel moet de inwoner de voorkeur eerst opnieuw instellen (KG9); die gaat vóór alles, want juist de
 * voorkeur is dan niet te vertrouwen.
 */
export function besluit(voorkeur: Kennisgevingvoorkeur | undefined, opnieuwInstellen = false): Besluit {
  if (opnieuwInstellen) return { versturen: false, reden: 'opnieuw instellen' };
  const { adres, wilKennisgeving } = voorkeur ?? GEEN_VOORKEUR;
  if (!wilKennisgeving) return { versturen: false, reden: 'afgemeld' };
  if (adres === null) return { versturen: false, reden: 'geen adres' };
  return { versturen: true, adres };
}

export interface Kennisgevingsmail {
  readonly onderwerp: string;
  readonly tekst: string;
}

/** De mail: alleen dat er een bericht klaarstaat, bij welke gemeente, en waar. */
export function kennisgevingsmail(gemeente: string, berichtenUrl: string): Kennisgevingsmail {
  return {
    onderwerp: `Er staat een bericht voor u klaar bij gemeente ${gemeente}`,
    tekst: [
      'Beste inwoner,',
      '',
      `Er staat een bericht voor u klaar in Mijn Wmo van gemeente ${gemeente}. U leest het na inloggen op:`,
      berichtenUrl,
      '',
      'Dit is een automatische e-mail; u kunt er niet op antwoorden. Wilt u deze e-mails niet meer krijgen?',
      'Dat past u aan bij Berichten in Mijn Wmo.',
      '',
      `Gemeente ${gemeente}`,
    ].join('\n'),
  };
}
