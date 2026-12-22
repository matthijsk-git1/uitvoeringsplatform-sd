import { type Berichtsoort, GEEN_VOORKEUR, type Kennisgevingvoorkeur } from './bericht.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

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

/**
 * Wat de kennisgever van een bericht weet: de soort en, bij een ontvangstbevestiging, de twee datums uit de
 * momentopname, bij een verslag het versienummer, en bij de ontvangstbevestiging van een aanvraag het einde van de
 * beslistermijn. Niet de rest van de inhoud (dreigingsmodel KG2).
 */
export type BerichtVoorDeMail =
  | {
      readonly soort: 'ontvangstbevestiging';
      readonly onderzoekTot: Kalenderdatum;
      readonly planTot: Kalenderdatum;
    }
  | { readonly soort: 'voorkeur opnieuw instellen' }
  | { readonly soort: 'verslag'; readonly versie: number }
  | { readonly soort: 'ontvangstbevestiging aanvraag'; readonly beslissingTot: Kalenderdatum }
  | { readonly soort: 'beschikking'; readonly bezwaarTot: Kalenderdatum };

interface Kennisgevingstekst {
  readonly watHetIs: string;
  readonly watHetBetekent: string;
  /** Null als er geen termijn is voor een handeling van de inwoner. */
  readonly termijn: string | null;
}

type TekstPerSoort = {
  readonly [S in Berichtsoort]: (bericht: Extract<BerichtVoorDeMail, { soort: S }>) => Kennisgevingstekst;
};

/**
 * R-021, B-007 art. 2:10 lid 2 (vanaf 2027-01-01): per soort bericht wat het is, wat het betekent en de termijn
 * (besluit 15, optie b; ADR-0031, aanvulling 2026-12-05). [P] De teksten stelt Matthijs vast. Een nieuwe soort bericht
 * krijgt pas een kennisgeving als hij hier een rij heeft (de typecheck en `kennisgeving.test.ts`).
 * - Ontvangstbevestiging: volgt R-008 en wat het portaal al toont (B-001 art. 2.3.2 lid 1 en 2; R-VB1, R-VB3: "in
 *   elk geval tot en met").
 * - Voorkeur opnieuw instellen (KG9): eigen productregel, zonder wettelijke claim, zoals het bericht zelf.
 * - Verslag (R-014, R-017): de tekst van het voorstel van 2026-12-06, vastgesteld door Matthijs op 2026-12-06. Versie 1
 *   is de schriftelijke weergave van B-001 art. 2.3.2 lid 8; daarmee is het onderzoek uitgevoerd (R-013) en kan een
 *   aanvraag (lid 9, R-016). Een latere versie ontstaat nu alleen na een verwerkt correctieverzoek (R-017). Geen termijn:
 *   art. 2.3.2 en R-015 t/m R-017 noemen geen termijn voor een handeling van de inwoner.
 * - Ontvangstbevestiging aanvraag (R-025, R-026): de gemeente beslist binnen twee weken na ontvangst (B-001 art. 2.3.5
 *   lid 2); de datum komt uit de momentopname. Geen termijn voor een handeling van de inwoner. Vastgesteld door Matthijs
 *   op 2026-12-20 (ADR-0037, aanvulling 2026-12-20).
 */
export const KENNISGEVINGSTEKST: TekstPerSoort = {
  ontvangstbevestiging: ({ onderzoekTot, planTot }) => ({
    watHetIs: 'Bevestiging dat wij uw melding voor ondersteuning hebben ontvangen.',
    watHetBetekent:
      `De gemeente onderzoekt uw situatie. Dat onderzoek is uiterlijk op ${formatteerLang(onderzoekTot)} klaar ` +
      '(Wmo 2015, art. 2.3.2 lid 1).',
    termijn:
      `U kunt een persoonlijk plan indienen, in elk geval tot en met ${formatteerLang(planTot)} ` +
      '(Wmo 2015, art. 2.3.2 lid 2).',
  }),
  'voorkeur opnieuw instellen': () => ({
    watHetIs: 'Uw keuze voor e-mail moet opnieuw worden ingesteld.',
    watHetBetekent: 'Tot u dat doet, krijgt u geen e-mail als er een nieuw bericht klaarstaat.',
    termijn: null,
  }),
  verslag: ({ versie }) =>
    versie === 1
      ? {
          watHetIs: 'Het verslag van het onderzoek naar uw situatie (Wmo 2015, art. 2.3.2 lid 8).',
          watHetBetekent:
            'Het onderzoek is daarmee uitgevoerd. U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9). ' +
            'In het verslag kunt u laten weten of het klopt, en om een correctie vragen.',
          termijn: null,
        }
      : {
          watHetIs: 'Een nieuwe versie van het verslag van het onderzoek, na uw verzoek om correctie.',
          watHetBetekent:
            'Deze versie vervangt de vorige. U kunt laten weten of deze versie klopt, en opnieuw om een correctie vragen.',
          termijn: null,
        },
  'ontvangstbevestiging aanvraag': ({ beslissingTot }) => ({
    watHetIs: 'Bevestiging dat wij uw aanvraag voor ondersteuning hebben ontvangen.',
    watHetBetekent:
      `De gemeente beslist uiterlijk op ${formatteerLang(beslissingTot)} op uw aanvraag ` +
      '(Wmo 2015, art. 2.3.5 lid 2).',
    termijn: null,
  }),
  // R-030 (tekst vastgesteld door Matthijs op 2026-12-20): dat het een beschikking is, dat bezwaar kan, zes weken en de laatste dag ([A]: de dagtekening plus 42
  // dagen, verschoven volgens Atw art. 1). Niet wat er is beslist of over welke voorziening (dreigingsmodel
  // `besluit.md` BS-I4).
  beschikking: ({ bezwaarTot }) => ({
    watHetIs: 'Een beschikking: het besluit van de gemeente op uw aanvraag voor ondersteuning.',
    watHetBetekent:
      'In het bericht leest u wat de gemeente heeft besloten. Bent u het er niet mee eens, dan kunt u bezwaar ' +
      'maken; in het bericht staat hoe.',
    termijn:
      `Bezwaar maken kan binnen zes weken na de dag waarop het besluit is bekendgemaakt: tot en met ` +
      `${formatteerLang(bezwaarTot)} (Awb, art. 6:7 en 6:8).`,
  }),
};

function tekstVoor(bericht: BerichtVoorDeMail): Kennisgevingstekst {
  switch (bericht.soort) {
    case 'ontvangstbevestiging':
      return KENNISGEVINGSTEKST.ontvangstbevestiging(bericht);
    case 'voorkeur opnieuw instellen':
      return KENNISGEVINGSTEKST['voorkeur opnieuw instellen'](bericht);
    case 'verslag':
      return KENNISGEVINGSTEKST.verslag(bericht);
    case 'ontvangstbevestiging aanvraag':
      return KENNISGEVINGSTEKST['ontvangstbevestiging aanvraag'](bericht);
    case 'beschikking':
      return KENNISGEVINGSTEKST.beschikking(bericht);
  }
}

const SLOT = (gemeente: string): string[] => [
  'Dit is een automatische e-mail; u kunt er niet op antwoorden. Wilt u deze e-mails niet meer krijgen?',
  'Dat past u aan bij Berichten in Mijn Wmo.',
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
  bericht: BerichtVoorDeMail,
  peildatum: Kalenderdatum,
): Kennisgevingsmail {
  const onderwerp = `Er staat een bericht voor u klaar bij gemeente ${gemeente}`;
  if (peildatum < LID_2_VANAF) {
    return {
      onderwerp,
      tekst: [
        'Beste inwoner,',
        '',
        `Er staat een bericht voor u klaar in Mijn Wmo van gemeente ${gemeente}. U leest het na inloggen op:`,
        berichtlink,
        '',
        ...SLOT(gemeente),
      ].join('\n'),
    };
  }
  const { watHetIs, watHetBetekent, termijn } = tekstVoor(bericht);
  return {
    onderwerp,
    tekst: [
      'Beste inwoner,',
      '',
      `Er staat een bericht voor u klaar in Mijn Wmo van gemeente ${gemeente}.`,
      '',
      `Wat het is: ${watHetIs}`,
      `Wat het betekent: ${watHetBetekent}`,
      ...(termijn === null ? [] : [`Termijn: ${termijn}`]),
      '',
      'U leest het bericht na inloggen op:',
      berichtlink,
      '',
      ...SLOT(gemeente),
    ].join('\n'),
  };
}
