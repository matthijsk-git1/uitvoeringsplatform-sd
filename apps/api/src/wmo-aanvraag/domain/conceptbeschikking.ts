import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from './aanvraag.js';
import {
  type Afwijzing,
  type Afwijzingsfeiten,
  type Afwijzingsfout,
  toetsAfwijzing,
  voorschriftBijAfwijzing,
  zelfdeAfwijzing,
} from './afwijzing.js';
import {
  type Afwijzingsinvoer,
  type DeelVanEenAfwijzing,
  ontbrekendBijAfwijzing,
  type Uitkomst,
  UITKOMSTEN,
} from '../../afwijzen/domain/gronden.js';
import { VOORSCHRIFT_NIET_BEHANDELEN } from '../../afwijzen/domain/aanvulling.js';
import {
  EENHEDEN,
  type Eenheid,
  FREQUENTIES,
  type Frequentie,
} from '../../berichtenverkeer/domain/toewijzingsbericht.js';

// R-028 Besluit voorbereiden en R-029 Toetsen (docs/context/wmo-aanvraag/regels.md; ADR-0037).
// De conceptbeschikking komt uit één vast sjabloon [P] (besluit 7). Het systeem vult de vaste blokken: de aanvraag,
// het wettelijk voorschrift (B-001 art. 2.3.5), de rechtsmiddelen (B-007 art. 3:45, 6:7), namens wie (B-007 art.
// 10:10) en de verwijzing naar het verstrekte verslag. De consulent vult de motivering (B-007 art. 3:46), de
// ingangsdatum, de einddatum en de omvang (B-002, R-031). Het systeem toetst alleen de vorm, geen criteria.
// De eenheid en de frequentie van de omvang komen uit de lijsten van de standaard (B-056), omdat de toewijzing voor de
// aanbieder ze overneemt (R-031). "Niet via het berichtenverkeer" zet de consulent bij het voorbereiden, met een
// verplichte reden (R-031; B-002 OP003).
// Het besluit is een toekenning of een afwijzing (R-088; ADR-0055, optie 1A). Een afwijzing heeft geen ingangsdatum, einddatum of omvang; wat er
// wel bij hoort, staat in `afwijzing.ts`.
// Niet behandelen (R-090) heeft geen van beide: alleen een motivering. Wat er ontbreekt, komt uit de vraag om aanvulling (`afwijzen/domain/aanvulling.ts`).
// De stand wordt afgeleid uit wat er is gebeurd (ADR-0037, optie 2A), niet apart bijgehouden.

/**
 * Vanaf deze dag beslist het college op grond van de Wmo 2015 (B-088 [F]). Een ingangsdatum of einddatum daarvoor kan dus niet, en is
 * bijna altijd een typefout in het jaartal (R-028; AUD-047).
 */
const EERSTE_DAG_WMO_2015 = kalenderdatum('2015-01-01');

/** De versie van het sjabloon; ze gaat mee in de beschikking (R-030). */
export const SJABLOONVERSIE = '2026-12';
export const SJABLOONVERSIE_AFWIJZING = 'afwijzing 2026-12';
export const SJABLOONVERSIE_NIET_BEHANDELEN = 'niet behandelen 2026-12';

export const TOETSINSTELLINGEN = ['altijd', 'nooit'] as const;
export type Toetsinstelling = (typeof TOETSINSTELLINGEN)[number];

export const STANDEN = [
  'concept',
  'wacht op toets',
  'teruggestuurd',
  'aanbieding vervallen',
  'wacht op vaststellen',
  'vastgesteld, nog te versturen',
  'bekendgemaakt',
  'ingetrokken',
  'doorgestuurd',
  'gesloten',
] as const;
export type Stand = (typeof STANDEN)[number];

export type Toetsuitkomst = 'goedgekeurd' | 'teruggestuurd';

/** Zoals de motivering van het verslag: ruim, maar begrensd (dreigingsmodel `besluit.md` BS-D2). */
export const MOTIVERING_MAX = 10_000;
/** De reden bij "niet via het berichtenverkeer": kort; ze kan over de veiligheid van de cliënt gaan, dus nooit loggen. */
export const REDEN_NIET_VIA_BERICHTENVERKEER_MAX = 500;

export interface Omvang {
  /** Een positief geheel getal. */
  readonly volume: number | null;
  /** Uit de lijst van de standaard, zoals `uur` (B-056). */
  readonly eenheid: Eenheid | null;
  /** Uit de lijst van de standaard, zoals `per week` (B-056). */
  readonly frequentie: Frequentie | null;
}

/** Wat de consulent invult (R-028). Een concept mag onvolledig zijn. */
export interface Conceptinhoud {
  readonly uitkomst: Uitkomst;
  /** Niet null als de uitkomst `afwijzing` is. Alleen bij een toekenning zijn de ingangsdatum, de einddatum, de omvang en de reden hieronder gevuld (R-088). */
  readonly afwijzing: Afwijzing | null;
  /** Vrije tekst met persoonsgegevens: nooit loggen. */
  readonly motivering: string | null;
  readonly ingangsdatum: Kalenderdatum | null;
  readonly einddatum: Kalenderdatum | null;
  readonly omvang: Omvang;
  /**
   * De reden waarom de toewijzing niet via het berichtenverkeer gaat (R-031; B-002 OP003), of null: dan gaat ze met
   * een bericht. Vrije tekst die over de veiligheid van de cliënt kan gaan: nooit loggen.
   */
  readonly redenNietViaBerichtenverkeer: string | null;
}

export interface Conceptinvoer {
  /** Zonder uitkomst is het een toekenning, zoals vóór R-088. */
  readonly uitkomst?: string | null | undefined;
  readonly afwijzing?: Afwijzingsinvoer | null | undefined;
  readonly motivering?: string | null | undefined;
  readonly ingangsdatum?: string | null | undefined;
  readonly einddatum?: string | null | undefined;
  readonly omvang?:
    | {
        readonly volume?: number | null | undefined;
        readonly eenheid?: string | null | undefined;
        readonly frequentie?: string | null | undefined;
      }
    | null
    | undefined;
  readonly nietViaBerichtenverkeer?: boolean | null | undefined;
  /** Verplicht als `nietViaBerichtenverkeer` waar is; anders telt ze niet. */
  readonly redenNietViaBerichtenverkeer?: string | null | undefined;
}

export type Conceptfout =
  | 'onbekende uitkomst'
  | 'toekenning met gegevens van een afwijzing'
  | 'afwijzing met gegevens van een toekenning'
  | 'niet behandelen met andere gegevens'
  | Afwijzingsfout
  | 'motivering te lang'
  | 'ingangsdatum is geen datum'
  | 'einddatum is geen datum'
  | 'ingangsdatum voor 2015'
  | 'einddatum voor 2015'
  | 'einddatum voor de ingangsdatum'
  | 'volume is geen positief geheel getal'
  | 'eenheid staat niet in de lijst'
  | 'frequentie staat niet in de lijst'
  | 'reden niet via het berichtenverkeer ontbreekt'
  | 'reden niet via het berichtenverkeer te lang';

const isEenheid = (waarde: string): waarde is Eenheid => (EENHEDEN as readonly string[]).includes(waarde);
const isFrequentie = (waarde: string): waarde is Frequentie => (FREQUENTIES as readonly string[]).includes(waarde);

/** Een waarde uit de opslag van vóór de lijsten (stap 8 liet vrije tekst toe) telt als niet ingevuld. */
export const eenheidUitOpslag = (waarde: string | null): Eenheid | null =>
  waarde !== null && isEenheid(waarde) ? waarde : null;
export const frequentieUitOpslag = (waarde: string | null): Frequentie | null =>
  waarde !== null && isFrequentie(waarde) ? waarde : null;

const tekst = (waarde: string | null | undefined): string | null => {
  const schoon = (waarde ?? '').trim();
  return schoon === '' ? null : schoon;
};

function datum(waarde: string | null | undefined): Kalenderdatum | null | 'ongeldig' {
  const schoon = tekst(waarde);
  if (schoon === null) return null;
  try {
    return kalenderdatum(schoon);
  } catch {
    return 'ongeldig';
  }
}

const isUitkomst = (waarde: string): waarde is Uitkomst => (UITKOMSTEN as readonly string[]).includes(waarde);

type Concepttoets =
  { readonly geldig: true; readonly inhoud: Conceptinhoud } | { readonly geldig: false; readonly fout: Conceptfout };

/** Staat er iets in dat alleen bij een toekenning hoort? */
const heeftDelenVanEenToekenning = (invoer: Conceptinvoer): boolean =>
  tekst(invoer.ingangsdatum) !== null ||
  tekst(invoer.einddatum) !== null ||
  (invoer.omvang?.volume ?? null) !== null ||
  tekst(invoer.omvang?.eenheid) !== null ||
  tekst(invoer.omvang?.frequentie) !== null ||
  invoer.nietViaBerichtenverkeer === true;

/** De vorm van een concept; leeg mag, fout niet. */
export function toetsConceptinvoer(invoer: Conceptinvoer, feiten: Afwijzingsfeiten): Concepttoets {
  const uitkomst = tekst(invoer.uitkomst) ?? 'toekenning';
  if (!isUitkomst(uitkomst)) return { geldig: false, fout: 'onbekende uitkomst' };
  const motivering = tekst(invoer.motivering);
  if (motivering !== null && motivering.length > MOTIVERING_MAX) return { geldig: false, fout: 'motivering te lang' };
  if (uitkomst === 'toekenning') {
    if (invoer.afwijzing != null) return { geldig: false, fout: 'toekenning met gegevens van een afwijzing' };
    return toetsToekenning(invoer, motivering);
  }
  const zonderHulp = {
    motivering,
    ingangsdatum: null,
    einddatum: null,
    omvang: { volume: null, eenheid: null, frequentie: null },
    redenNietViaBerichtenverkeer: null,
  };
  if (uitkomst === 'niet behandelen') {
    if (invoer.afwijzing != null || heeftDelenVanEenToekenning(invoer)) {
      return { geldig: false, fout: 'niet behandelen met andere gegevens' };
    }
    return { geldig: true, inhoud: { uitkomst, afwijzing: null, ...zonderHulp } };
  }
  if (heeftDelenVanEenToekenning(invoer)) {
    return { geldig: false, fout: 'afwijzing met gegevens van een toekenning' };
  }
  const toets = toetsAfwijzing(invoer.afwijzing ?? {}, feiten);
  if (!toets.geldig) return toets;
  return { geldig: true, inhoud: { uitkomst, afwijzing: toets.afwijzing, ...zonderHulp } };
}

/** [A] De einddatum ligt niet vóór de ingangsdatum (R-028). */
function toetsToekenning(invoer: Conceptinvoer, motivering: string | null): Concepttoets {
  const ingangsdatum = datum(invoer.ingangsdatum);
  if (ingangsdatum === 'ongeldig') return { geldig: false, fout: 'ingangsdatum is geen datum' };
  if (ingangsdatum !== null && ingangsdatum < EERSTE_DAG_WMO_2015) {
    return { geldig: false, fout: 'ingangsdatum voor 2015' };
  }
  const einddatum = datum(invoer.einddatum);
  if (einddatum === 'ongeldig') return { geldig: false, fout: 'einddatum is geen datum' };
  if (einddatum !== null && einddatum < EERSTE_DAG_WMO_2015) return { geldig: false, fout: 'einddatum voor 2015' };
  if (ingangsdatum !== null && einddatum !== null && einddatum < ingangsdatum) {
    return { geldig: false, fout: 'einddatum voor de ingangsdatum' };
  }
  const volume = invoer.omvang?.volume ?? null;
  if (volume !== null && (!Number.isInteger(volume) || volume <= 0 || volume > 9999)) {
    return { geldig: false, fout: 'volume is geen positief geheel getal' };
  }
  const eenheid = tekst(invoer.omvang?.eenheid);
  if (eenheid !== null && !isEenheid(eenheid)) return { geldig: false, fout: 'eenheid staat niet in de lijst' };
  const frequentie = tekst(invoer.omvang?.frequentie);
  if (frequentie !== null && !isFrequentie(frequentie)) {
    return { geldig: false, fout: 'frequentie staat niet in de lijst' };
  }
  // R-031: zonder reden kan "niet via het berichtenverkeer" niet (GC-160); zonder het vinkje telt de reden niet.
  const reden = invoer.nietViaBerichtenverkeer === true ? tekst(invoer.redenNietViaBerichtenverkeer) : null;
  if (invoer.nietViaBerichtenverkeer === true && reden === null) {
    return { geldig: false, fout: 'reden niet via het berichtenverkeer ontbreekt' };
  }
  if (reden !== null && reden.length > REDEN_NIET_VIA_BERICHTENVERKEER_MAX) {
    return { geldig: false, fout: 'reden niet via het berichtenverkeer te lang' };
  }
  return {
    geldig: true,
    inhoud: {
      uitkomst: 'toekenning',
      afwijzing: null,
      motivering,
      ingangsdatum,
      einddatum,
      omvang: { volume, eenheid, frequentie },
      redenNietViaBerichtenverkeer: reden,
    },
  };
}

export const VERPLICHTE_DELEN = ['motivering', 'ingangsdatum', 'einddatum', 'omvang'] as const;
export type VerplichtDeel = (typeof VERPLICHTE_DELEN)[number] | DeelVanEenAfwijzing;

/** Wat ontbreekt om aan te bieden of vast te stellen (R-028, R-030, R-088); leeg als alles er is. */
export function ontbrekendeDelen(inhoud: Conceptinhoud): VerplichtDeel[] {
  if (inhoud.afwijzing !== null) return ontbrekendBijAfwijzing(inhoud.motivering, inhoud.afwijzing);
  if (inhoud.uitkomst === 'niet behandelen') return inhoud.motivering === null ? ['motivering'] : [];
  const { volume, eenheid, frequentie } = inhoud.omvang;
  return VERPLICHTE_DELEN.filter((deel) =>
    deel === 'omvang' ? volume === null || eenheid === null || frequentie === null : inhoud[deel] === null,
  );
}

export function zelfdeInhoud(a: Conceptinhoud, b: Conceptinhoud): boolean {
  return (
    a.uitkomst === b.uitkomst &&
    zelfdeAfwijzing(a.afwijzing, b.afwijzing) &&
    a.motivering === b.motivering &&
    a.ingangsdatum === b.ingangsdatum &&
    a.einddatum === b.einddatum &&
    a.omvang.volume === b.omvang.volume &&
    a.omvang.eenheid === b.omvang.eenheid &&
    a.omvang.frequentie === b.omvang.frequentie &&
    a.redenNietViaBerichtenverkeer === b.redenNietViaBerichtenverkeer
  );
}

/** Wat er met de laatste versie van het concept is gebeurd. */
export interface Verloop {
  readonly toets: Toetsinstelling;
  /** Trok de cliënt de aanvraag in (R-048)? Dan komt er geen besluit. */
  readonly ingetrokken: boolean;
  /** De zaak eindigde zonder besluit (R-091, R-092), zolang dat zo is. Weggelaten: niet. */
  readonly einde?: 'doorgestuurd' | 'gesloten' | null;
  /** Is de beschikking vastgesteld (R-030)? Zonder bekendmaking moet ze nog op de post. */
  readonly vastgesteld: boolean;
  readonly bekendgemaakt: boolean;
  /** Is de laatste versie aangeboden? Een nieuwe versie is dat nog niet, ook niet na een goedkeuring (R-029). */
  readonly aangeboden: boolean;
  /** De uitkomst van de toets op die aanbieding, of null. */
  readonly uitkomst: Toetsuitkomst | null;
  /** Is er op de laatst verstrekte versie van het verslag aangeboden (`isOpLaatsteVerslag`)? */
  readonly opLaatsteVerslag: boolean;
  /** Is er sinds het aanbieden niets veranderd aan de toets en de ondertekening (`isOpHuidigeInrichting`)? */
  readonly opHuidigeInrichting: boolean;
  /** Zijn de aanbieder en het product nog die van het aanbieden (`isOpHuidigAanbod`)? */
  readonly opHuidigAanbod: boolean;
  /** Gaat de hulp pas in als de gemeente het product niet meer toekent (`isGestopt`)? */
  readonly productBeeindigd: boolean;
  /** Is het besluit om de aanvraag niet te behandelen, terwijl dat niet meer kan (`nietBehandelenOp`; R-090)? */
  readonly nietBehandelenVoorbij: boolean;
  /** Kwam er na het aanbieden nog een gevraagd stuk binnen (`isAangevuldNa`; R-090)? */
  readonly aangevuld: boolean;
}

/** Waar een aangeboden besluit op steunt, uit de instelling van de gemeente (R-029, R-030). */
export interface Besluitinrichting {
  readonly toets: Toetsinstelling;
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
}

/**
 * Wat is getoetst, wordt vastgesteld (ADR-0037, aanvulling 2026-12-24): een aanbieding geldt voor de toets en de ondertekening van toen. Null
 * is een aanbieding van vóór migratie 0066. Daarvan is niet bekend wat er gold, en dan verandert er niets aan.
 */
export function isOpHuidigeInrichting(aangebodenOp: Besluitinrichting | null, nu: Besluitinrichting): boolean {
  return (
    aangebodenOp === null ||
    (aangebodenOp.toets === nu.toets &&
      aangebodenOp.functie === nu.functie &&
      aangebodenOp.mandaatbesluit === nu.mandaatbesluit)
  );
}

/** Waarom een aanbieding is vervallen. */
export type Vervalreden =
  | 'verslag veranderd'
  | 'niet behandelen kan niet meer'
  | 'aanvulling ontvangen'
  | 'product beëindigd'
  | 'aanbod veranderd'
  | 'inrichting veranderd';

type Geldigheid = Pick<
  Verloop,
  | 'opLaatsteVerslag'
  | 'opHuidigeInrichting'
  | 'opHuidigAanbod'
  | 'productBeeindigd'
  | 'nietBehandelenVoorbij'
  | 'aangevuld'
>;

/**
 * Waarom een aanbieding niet meer geldt, of null. Is er meer veranderd, dan gaat het verslag voor, want dat moet de consulent lezen. Daarna wat er na
 * een vraag om aanvulling veranderde: dat kan een ander besluit vragen. Een
 * gestopt product gaat voor de rest: daar moet hij iets voor aanpassen. Een andere aanbieder gaat voor de inrichting, want die raakt de hulp zelf.
 */
export function redenVervallen(aanbieding: Geldigheid): Vervalreden | null {
  if (!aanbieding.opLaatsteVerslag) return 'verslag veranderd';
  if (aanbieding.nietBehandelenVoorbij) return 'niet behandelen kan niet meer';
  if (aanbieding.aangevuld) return 'aanvulling ontvangen';
  if (aanbieding.productBeeindigd) return 'product beëindigd';
  if (!aanbieding.opHuidigAanbod) return 'aanbod veranderd';
  return aanbieding.opHuidigeInrichting ? null : 'inrichting veranderd';
}

/** In een aanbieding: er was geen verstrekt verslag (R-028, GC-194). Een versie van het verslag begint bij 1. */
export const ZONDER_VERSLAG = 0;

/**
 * Een aanbieding geldt voor één versie van het verslag (R-028; ADR-0037, aanvulling 2026-12-23). Null is een
 * aanbieding van vóór migratie 0054: op welke versie zij rust, is niet bekend, en dan geldt zij niet.
 */
export function isOpLaatsteVerslag(aangebodenOp: number | null, laatsteVersie: number | undefined): boolean {
  return aangebodenOp === (laatsteVersie ?? ZONDER_VERSLAG);
}

/**
 * Zag wie de handeling doet de laatst verstrekte versie van het verslag? Null is "er stond geen verslag"; undefined is
 * niet meegestuurd, en dat is nooit goed.
 */
export function zagLaatsteVerslag(gezien: number | null | undefined, laatsteVersie: number | undefined): boolean {
  return gezien !== undefined && gezien === (laatsteVersie ?? null);
}

/**
 * De stand van de conceptbeschikking (R-029), afgeleid. Bij de instelling `nooit` wacht een aangeboden versie meteen
 * op vaststellen. De toets gaat over de versie zoals ze is aangeboden: een nieuwe versie is weer `concept`. Komt er
 * na het aanbieden een nieuwe versie van het verslag, verandert de toets, de ondertekening, de aanbieder of het product van de gemeente, of stopt het product
 * vóór de ingangsdatum, komt er een gevraagd stuk binnen of kan niet behandelen niet meer (R-090), dan vervalt de aanbieding met haar goedkeuring (R-028); wat de
 * toetser terugstuurde, blijft teruggestuurd. Wat vaststaat of is ingetrokken
 * (R-048), verandert niet meer.
 */
export function standVan(verloop: Verloop): Stand {
  if (verloop.ingetrokken) return 'ingetrokken';
  if (verloop.einde != null) return verloop.einde;
  if (verloop.bekendgemaakt) return 'bekendgemaakt';
  if (verloop.vastgesteld) return 'vastgesteld, nog te versturen';
  if (!verloop.aangeboden) return 'concept';
  if (verloop.uitkomst === 'teruggestuurd') return 'teruggestuurd';
  if (redenVervallen(verloop) !== null) return 'aanbieding vervallen';
  if (verloop.toets === 'nooit' || verloop.uitkomst === 'goedgekeurd') return 'wacht op vaststellen';
  return 'wacht op toets';
}

/**
 * Wie toetst of vaststelt, is niet wie voorbereidde [P] (R-029, R-030; dreigingsmodel `besluit.md` BS-E1 en BS-E2). Bij de toets is dat wie
 * een versie van de conceptbeschikking opsloeg of aanbood; bij het vaststellen ook wie aan het verslag schreef.
 */
export function isEigenZaak(medewerker: string, voorbereiders: readonly string[]): boolean {
  return voorbereiders.includes(medewerker);
}

/** De vaste blokken van het sjabloon (R-028): door het systeem gevuld, niet te wijzigen. */
export interface VasteBlokken {
  readonly sjabloonversie: string;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  /** Null zolang er geen concept is: het systeem stelt geen uitkomst voor (R-088). */
  readonly uitkomst: 'toekenning in natura' | 'afwijzing' | 'niet behandelen' | null;
  readonly wettelijkVoorschrift: string;
  readonly rechtsmiddelen: string;
  /** Null als de functie niet is ingesteld; dan weigert vaststellen (R-030, GC-146). */
  readonly namens: string | null;
  readonly mandaatbesluit: string | null;
  /** De verwijzing naar het verstrekte verslag; null als er geen is (R-028, open vraag). */
  readonly verslag: { readonly versie: number; readonly verstrektOp: string } | null;
}

function sjabloonversieBij(uitkomst: Uitkomst): string {
  switch (uitkomst) {
    case 'toekenning':
      return SJABLOONVERSIE;
    case 'afwijzing':
      return SJABLOONVERSIE_AFWIJZING;
    case 'niet behandelen':
      return SJABLOONVERSIE_NIET_BEHANDELEN;
  }
}

function voorschriftBij({ uitkomst, afwijzing }: Pick<Conceptinhoud, 'uitkomst' | 'afwijzing'>): string {
  if (uitkomst === 'niet behandelen') return VOORSCHRIFT_NIET_BEHANDELEN;
  return afwijzing === null ? 'Wmo 2015, art. 2.3.5' : voorschriftBijAfwijzing(afwijzing);
}

export function vasteBlokken(gegevens: {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: Voorziening;
  /** De naam van de gemeente zoals ze op de beschikking staat. */
  readonly gemeente: string;
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
  readonly verslag: { readonly versie: number; readonly verstrektOp: string } | null;
  /** Van het laatste concept, of null zolang er geen is. */
  readonly besluit: Pick<Conceptinhoud, 'uitkomst' | 'afwijzing'> | null;
}): VasteBlokken {
  const { besluit } = gegevens;
  const college = `het college van burgemeester en wethouders van ${gegevens.gemeente}`;
  return {
    sjabloonversie: sjabloonversieBij(besluit?.uitkomst ?? 'toekenning'),
    aanvraagdatum: gegevens.aanvraagdatum,
    voorziening: { id: gegevens.voorziening.id, naam: gegevens.voorziening.naam },
    // Toekennen kan alleen in natura (besluit 7 en 10).
    uitkomst: besluit === null ? null : besluit.uitkomst === 'toekenning' ? 'toekenning in natura' : besluit.uitkomst,
    wettelijkVoorschrift: besluit === null ? 'Wmo 2015, art. 2.3.5' : voorschriftBij(besluit),
    rechtsmiddelen: `U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij ${college} (Awb, art. 6:7 en 3:45).`,
    namens: gegevens.functie === null ? null : `namens ${college}, ${gegevens.functie}`,
    mandaatbesluit: gegevens.mandaatbesluit,
    verslag: gegevens.verslag === null ? null : { ...gegevens.verslag },
  };
}
