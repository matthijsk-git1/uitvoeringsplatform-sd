import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Zaakverwijzing } from '../../zaakverwijzing.js';
import { GEEN_VOORKEUR, type Kennisgevingvoorkeur } from './voorkeur.js';

// R-021 De kennisgeving per e-mail (docs/context/wmo-melding/regels.md; ADR-0031, bouw B3b).
// - Binnen 48 uur nadat een bericht toegankelijk werd een elektronische kennisgeving, tenzij de inwoner liet
//   weten die niet te willen (B-007 art. 2:10 lid 1) [F]. De Algemene termijnenwet geldt niet voor uren
//   (B-006 art. 4 onder a) [F]: de 48 uur lopen door het weekend.
// - [A] 48 uur is verstreken tijd (48 x 3600 seconden), ook bij de overgang van zomer- naar wintertijd.
// - Opnieuw proberen na een mislukte poging: na 5 minuten, zonder maximum, ook na de 48 uur [P] (ADR-0031,
//   aanvulling B3b).
// - De mail bevat geen persoonsgegevens en niets over de zaak (ADR-0031).
// - Vanaf 2027-01-01 ontsluit de kennisgeving het bericht, of noemt ze de aard, de rechtsgevolgen en zo nodig de
//   termijn (B-007 art. 2:10 lid 2, in werking per 2027-01-01 volgens Stb. 2024, 321, punt 4) [F]. Gekozen: beide
//   (besluit 15, Matthijs 2026-12-05; ADR-0031, aanvulling 2026-12-05) [P]. De link gaat naar het bericht zelf
//   (optie a, al vóór 2027), en vanaf 2027-01-01 noemt de mail per soort bericht wat het is, wat het betekent en de
//   datum als er een termijn is (optie b). Zo voldoet de mail in beide lezingen van "ontsluiten". [Q] De vragen voor
//   de juridische toets in ADR-0031 blijven open. De datums komen uit de momentopname van het bericht (art. 2:25),
//   niet opnieuw berekend.
// - Na een herstel uit een back-up is de voorkeur niet te vertrouwen: geen mail tot de inwoner de voorkeur
//   opnieuw instelt [P] (ADR-0031, aanvulling 2026-11-14; dreigingsmodel kennisgeving KG9; besluit van de
//   eigenaar 2026-11-13).

export const TERMIJN_UREN = 48;
export const OPNIEUW_NA_MINUTEN = 5;

export const UITKOMSTEN = ['verstuurd', 'mislukt', 'niet verstuurd'] as const;
export type Uitkomst = (typeof UITKOMSTEN)[number];

/** Een vaste code, nooit een foutmelding van de mailserver: die kan het adres bevatten. */
export const REDENEN = [
  'geen adres',
  'afgemeld',
  'opnieuw instellen',
  'niet meer bevoegd',
  'mailserver',
  'gezagsbron',
] as const;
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

/** Een bericht waarvan de kennisgeving nog niet is afgerond: niet verstuurd, en ook niet bewust niet verstuurd (`afgerond`). */
export interface OpenKennisgeving {
  /** Het ID van de zaak waar het bericht bij hoort: een melding, of bij Jeugd een aanvraag. */
  readonly zaak: string;
  /** Het zaaknummer: dat leest de teamleider (R-051). */
  readonly zaaknummer: string;
  /** ISO-tijdstip. */
  readonly toegankelijkOp: string;
}

/**
 * De zaken waarvan de teamleider ziet dat de e-mail na 48 uur nog niet weg is (AUD-045; ADR-0031, aanvulling 2026-12-25). Het oudste
 * bericht eerst en elke zaak één keer. Zonder poging telt ook: dan staat de kennisgever stil.
 */
export function zakenZonderEmail(open: readonly OpenKennisgeving[], nu: string): Zaakverwijzing[] {
  const teLate = open
    .filter((o) => teLaat(o.toegankelijkOp, nu))
    .sort((a, b) => Date.parse(a.toegankelijkOp) - Date.parse(b.toegankelijkOp) || (a.zaak < b.zaak ? -1 : 1));
  return [...new Map(teLate.map((o) => [o.zaak, { id: o.zaak, zaaknummer: o.zaaknummer }])).values()];
}

export type Besluit =
  | { readonly versturen: true; readonly adres: string }
  | { readonly versturen: false; readonly reden: 'geen adres' | 'afgemeld' | 'opnieuw instellen' };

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

/**
 * R-021, B-007 art. 2:10 lid 2: de link naar het bericht zelf in het portaal (`/berichten/:id`). Het ID van het
 * bericht is willekeurig en zegt niets over de zaak (dreigingsmodel KG11); lezen kan alleen na inloggen, en alleen
 * de inwoner van het bericht (anders 404).
 */
export function linkNaarBericht(portaalUrl: string, bericht: string): string {
  return `${portaalUrl.replace(/\/+$/, '')}/berichten/${encodeURIComponent(bericht)}`;
}

/** Art. 2:10 lid 2 Awb geldt vanaf deze datum (Stb. 2024, 321, punt 4; B-007, B-035). */
export const LID_2_VANAF = '2027-01-01';

/** Wat een domein over een soort bericht in de mail zet, vanaf 2027-01-01. */
export interface Kennisgevingstekst {
  readonly watHetIs: string;
  readonly watHetBetekent: string;
  /** Null als er geen termijn is voor een handeling van de inwoner. */
  readonly termijn: string | null;
}

const SLOT = (gemeente: string, plek: string): string[] => [
  'Dit is een automatische e-mail; u kunt er niet op antwoorden. Wilt u deze e-mails niet meer krijgen?',
  `Dat past u aan bij Berichten in ${plek}.`,
  '',
  `Gemeente ${gemeente}`,
];

/**
 * De mail. `peildatum`: de dag van de kennisgeving, in Nederlandse tijd. Vóór 2027-01-01 alleen dat er een bericht
 * klaarstaat, bij welke gemeente, en de link naar dat bericht. Vanaf 2027-01-01 ook wat het bericht is, wat het
 * betekent en de termijn (art. 2:10 lid 2). Het onderwerp blijft gelijk: daar staat niets over het bericht in. Nooit
 * een naam, een kenmerk van de melding of de hulpvraag.
 */
export function kennisgevingsmail(
  gemeente: string,
  berichtlink: string,
  bericht: Kennisgevingstekst,
  peildatum: Kalenderdatum,
  /** Waar het bericht staat, zoals de inwoner het kent. */
  plek: string,
): Kennisgevingsmail {
  const onderwerp = `Er staat een bericht voor u klaar bij gemeente ${gemeente}`;
  if (peildatum < LID_2_VANAF) {
    return {
      onderwerp,
      tekst: [
        'Beste inwoner,',
        '',
        `Er staat een bericht voor u klaar in ${plek} van gemeente ${gemeente}. U leest het na inloggen op:`,
        berichtlink,
        '',
        ...SLOT(gemeente, plek),
      ].join('\n'),
    };
  }
  const { watHetIs, watHetBetekent, termijn } = bericht;
  return {
    onderwerp,
    tekst: [
      'Beste inwoner,',
      '',
      `Er staat een bericht voor u klaar in ${plek} van gemeente ${gemeente}.`,
      '',
      `Wat het is: ${watHetIs}`,
      `Wat het betekent: ${watHetBetekent}`,
      ...(termijn === null ? [] : [`Termijn: ${termijn}`]),
      '',
      'U leest het bericht na inloggen op:',
      berichtlink,
      '',
      ...SLOT(gemeente, plek),
    ].join('\n'),
  };
}
