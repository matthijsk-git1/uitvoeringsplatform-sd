import type { GeenWerkdag } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, formatteerLang } from '../../kalender/domain/kalenderdatum.js';
import { zesWekenVanaf } from '../../kalender/domain/zes-weken.js';
import type { Voorziening } from './aanvraag.js';
import { grondenInHetBesluit } from './afwijzing.js';
import type { Grondtekst } from '../../afwijzen/domain/gronden.js';
import {
  NIET_BEHANDELEN_VELDEN,
  type NietBehandelen,
  nietBehandelenInHetBesluit,
  type NietBehandelentekst,
} from '../../afwijzen/domain/aanvulling.js';
import {
  type Conceptinhoud,
  ontbrekendeDelen,
  type Stand,
  type VasteBlokken,
  type VerplichtDeel,
} from './conceptbeschikking.js';

// R-030 Vaststellen en bekendmaken (docs/context/wmo-aanvraag/regels.md; ADR-0037).
// - B-007, Awb art. 3:40 en 3:41 lid 1 [F]: een besluit werkt pas na bekendmaking, door toezending aan de aanvrager.
//   Via het portaal is dat één handeling [P] (besluit 4): wat is vastgesteld, is ook bekendgemaakt. Stemde de cliënt
//   daar niet mee in (art. 2:8 [F]), dan gaat de beschikking per post: vaststellen legt de tekst vast, en de dag van
//   verzending maakt haar bekend [P] (besluit van 2026-12-23; ADR-0037, aanvulling).
// - B-007, Awb art. 3:45, 3:46, 3:47 lid 1 en 10:10 [F]: de rechtsmiddelen, de motivering, het wettelijk voorschrift
//   en namens wie staan in het besluit. Geen naam van een medewerker [P] (besluit 6).
// - B-007, Awb art. 6:7 en 6:8 lid 1 [F]: de bezwaartermijn is zes weken en begint de dag na de bekendmaking.
// - De dagtekening is de dag van vaststellen in Nederlandse tijd [P]. De laatste dag van de bezwaartermijn voor de
//   kennisgeving [A]: de dag van bekendmaken plus 42 dagen, verschoven volgens B-006, Atw art. 1 lid 1; [Q] voor de
//   juridische toets (R-030).
// Het domein leest de klok niet: de dag van bekendmaken komt binnen als parameter.

export interface Bezwaartermijn {
  readonly regel: 'R-030';
  /** De dag van bekendmaken; de termijn begint de dag erna (art. 6:8 lid 1). */
  readonly dagVanBekendmaken: Kalenderdatum;
  /** De dag van bekendmaken + 42 dagen, vóór een eventuele verschuiving door de Atw. */
  readonly zesWekenNaBekendmaken: Kalenderdatum;
  /** De laatste dag waarop bezwaar kan. */
  readonly laatsteDag: Kalenderdatum;
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly bronnen: readonly string[];
}

/** [A] De laatste dag van de bezwaartermijn (concept-case GC-151). Buiten de feestdagentabel een fout (ADR-0015). */
export function bepaalBezwaartermijn(dagVanBekendmaken: Kalenderdatum): Bezwaartermijn {
  const { zesWekenErna, laatsteDag, verschuiving } = zesWekenVanaf(dagVanBekendmaken);
  return {
    regel: 'R-030',
    dagVanBekendmaken,
    zesWekenNaBekendmaken: zesWekenErna,
    laatsteDag,
    verschuiving,
    bronnen: verschuiving === null ? ['B-007'] : ['B-007', 'B-006'],
  };
}

/** Wat er moet zijn om vast te stellen: de delen van de consulent (R-028) en de ondertekening uit de configuratie. */
export type OntbrekendDeel = VerplichtDeel | 'functie' | 'mandaatbesluit';

/** Wat ontbreekt om vast te stellen (R-030 punt 3; concept-case GC-146); leeg als alles er is. */
export function ontbreektVoorVaststellen(
  inhoud: Conceptinhoud,
  ondertekening: { readonly functie: string | null; readonly mandaatbesluit: string | null },
): OntbrekendDeel[] {
  return [
    ...ontbrekendeDelen(inhoud),
    ...(ondertekening.functie === null ? (['functie'] as const) : []),
    ...(ondertekening.mandaatbesluit === null ? (['mandaatbesluit'] as const) : []),
  ];
}

export type RedenNietVaststellen = 'niet aangeboden' | 'toets ontbreekt' | 'teruggestuurd' | 'aanbieding vervallen';

/**
 * R-030 punt 2: vaststellen kan alleen als de laatste versie is aangeboden en, waar de gemeente toetst, is
 * goedgekeurd en daarna niet veranderd. Dat is precies de stand `wacht op vaststellen` (R-029). Geeft de reden
 * waarom het niet kan, of null. Al vastgesteld, `bekendgemaakt`, `ingetrokken`, `doorgestuurd`, `gesloten` en `aanbieding vervallen` zijn geen weigering op de
 * inhoud maar een conflict; die toetst de use case eerder.
 */
export function redenNietVaststellen(stand: Stand | null): RedenNietVaststellen | null {
  switch (stand) {
    case 'wacht op vaststellen':
    case 'vastgesteld, nog te versturen':
    case 'bekendgemaakt':
    case 'ingetrokken':
    case 'doorgestuurd':
    case 'gesloten':
      return null;
    case 'wacht op toets':
      return 'toets ontbreekt';
    case 'teruggestuurd':
      return 'teruggestuurd';
    case 'aanbieding vervallen':
      return 'aanbieding vervallen';
    case 'concept':
    case null:
      return 'niet aangeboden';
  }
}

/** [F] B-007 art. 2:8 en 3:41: via het portaal alleen met instemming van de cliënt, en anders per post. */
export type Bekendmakingskanaal = 'portaal' | 'post';

/** Wat elke beschikking heeft, wat ook de uitkomst is. */
interface Beschikkingdelen {
  readonly sjabloonversie: string;
  /** De dag van vaststellen, in Nederlandse tijd; via het portaal ook de dag van bekendmaken. */
  readonly dagtekening: Kalenderdatum;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  /** De beslissing in één zin, uit de vaste delen. */
  readonly besluit: string;
  /** Vrije tekst van de consulent, met persoonsgegevens: nooit loggen. */
  readonly motivering: string;
  readonly wettelijkVoorschrift: string;
  readonly rechtsmiddelen: string;
  /** "namens het college van burgemeester en wethouders van [gemeente], [functie]" (B-007 art. 10:10). */
  readonly namens: string;
  readonly mandaatbesluit: string;
  readonly verslag: { readonly versie: number; readonly verstrektOp: string } | null;
}

export interface Toekenningstekst extends Beschikkingdelen {
  readonly uitkomst: 'toekenning in natura';
  readonly ingangsdatum: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  readonly omvang: { readonly volume: number; readonly eenheid: string; readonly frequentie: string };
}

/** Een afwijzing (R-088): zonder ingangsdatum, einddatum en omvang, en zonder aanbieder. */
export interface Afwijzingstekst extends Beschikkingdelen {
  readonly uitkomst: 'afwijzing';
  readonly gronden: readonly Grondtekst[];
  /** Alleen bij `werkt niet mee`: wat de gemeente vroeg. Vrije tekst: nooit loggen. */
  readonly gevraagd: string | null;
}

/** Niet behandelen (R-090): wat er ontbreekt en wanneer de gemeente erom vroeg. */
export interface NietBehandelenbeschikking extends Beschikkingdelen, NietBehandelentekst {
  readonly uitkomst: 'niet behandelen';
}

/**
 * De beschikking zoals ze is vastgesteld: de volledige tekst uit het sjabloon als momentopname. Ze
 * verandert daarna nooit (R-030). Zonder naam of ID van een medewerker (besluit 6; concept-case GC-156).
 */
export type Beschikkingtekst = Toekenningstekst | Afwijzingstekst | NietBehandelenbeschikking;

/** De velden van de beschikking; een test bewaakt dat er niets bij komt (BS-I4). */
const VELDEN_VAN_ELKE_BESCHIKKING = [
  'sjabloonversie',
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'uitkomst',
  'besluit',
  'motivering',
  'wettelijkVoorschrift',
  'rechtsmiddelen',
  'namens',
  'mandaatbesluit',
  'verslag',
] as const satisfies readonly (keyof Beschikkingtekst)[];

export const BESCHIKKINGTEKST_VELDEN = [
  ...VELDEN_VAN_ELKE_BESCHIKKING,
  'ingangsdatum',
  'einddatum',
  'omvang',
] as const satisfies readonly (keyof Toekenningstekst)[];

export const AFWIJZINGSTEKST_VELDEN = [
  ...VELDEN_VAN_ELKE_BESCHIKKING,
  'gronden',
  'gevraagd',
] as const satisfies readonly (keyof Afwijzingstekst)[];

export const NIET_BEHANDELEN_TEKST_VELDEN = [
  ...VELDEN_VAN_ELKE_BESCHIKKING,
  ...NIET_BEHANDELEN_VELDEN,
] as const satisfies readonly (keyof NietBehandelenbeschikking)[];

/**
 * Stelt de beschikking op uit de vaste blokken en de laatste versie van het concept. Geeft `undefined` als een
 * verplicht deel ontbreekt; de use case toetst dat eerder met `ontbreektVoorVaststellen` en noemt dan wat ontbreekt.
 */
export function stelBeschikkingOp(
  vast: VasteBlokken,
  inhoud: Conceptinhoud,
  dagtekening: Kalenderdatum,
  /** Waarom niet behandelen kan (`nietBehandelenOp`); alleen bij die uitkomst nodig. */
  nietBehandelen: NietBehandelen | null = null,
): Beschikkingtekst | undefined {
  const { motivering, ingangsdatum, einddatum, omvang, afwijzing } = inhoud;
  if (motivering === null || vast.namens === null || vast.mandaatbesluit === null) return undefined;
  const delen = {
    sjabloonversie: vast.sjabloonversie,
    dagtekening,
    aanvraagdatum: vast.aanvraagdatum,
    voorziening: { id: vast.voorziening.id, naam: vast.voorziening.naam },
    motivering,
    wettelijkVoorschrift: vast.wettelijkVoorschrift,
    rechtsmiddelen: vast.rechtsmiddelen,
    namens: vast.namens,
    mandaatbesluit: vast.mandaatbesluit,
    verslag: vast.verslag === null ? null : { ...vast.verslag },
  };
  if (afwijzing !== null) {
    if (ontbrekendeDelen(inhoud).length > 0) return undefined;
    return {
      ...delen,
      uitkomst: 'afwijzing',
      besluit: `Wij wijzen uw aanvraag van ${formatteerLang(vast.aanvraagdatum)} voor ${vast.voorziening.naam} af.`,
      gronden: grondenInHetBesluit(afwijzing),
      gevraagd: afwijzing.gevraagd,
    };
  }
  if (inhoud.uitkomst === 'niet behandelen') {
    if (nietBehandelen === null) return undefined;
    return {
      ...delen,
      uitkomst: 'niet behandelen',
      besluit:
        `Wij behandelen uw aanvraag van ${formatteerLang(vast.aanvraagdatum)} voor ${vast.voorziening.naam} niet, omdat wij niet alles hebben ` +
        'wat daarvoor nodig is.',
      ...nietBehandelenInHetBesluit(nietBehandelen),
    };
  }
  if (
    ingangsdatum === null ||
    einddatum === null ||
    omvang.volume === null ||
    omvang.eenheid === null ||
    omvang.frequentie === null
  ) {
    return undefined;
  }
  return {
    ...delen,
    uitkomst: 'toekenning in natura',
    besluit:
      `Op uw aanvraag van ${formatteerLang(vast.aanvraagdatum)} kennen wij u ${vast.voorziening.naam} toe, in natura: ` +
      `${omvang.volume} ${omvang.eenheid} ${omvang.frequentie}, van ${formatteerLang(ingangsdatum)} tot en met ` +
      `${formatteerLang(einddatum)}.`,
    ingangsdatum,
    einddatum,
    omvang: { volume: omvang.volume, eenheid: omvang.eenheid, frequentie: omvang.frequentie },
  };
}

/**
 * Het bericht van de soort `beschikking` voor de cliënt (R-021, R-030): de volledige tekst, met de laatste dag van de
 * bezwaartermijn voor de kennisgeving.
 */
export type Beschikkingbericht = Beschikkingtekst & {
  /** [A] De laatste dag waarop bezwaar kan (`bepaalBezwaartermijn`). */
  readonly bezwaarTot: Kalenderdatum;
};
