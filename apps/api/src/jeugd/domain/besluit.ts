import {
  EENHEDEN,
  type Eenheid,
  FREQUENTIES,
  type Frequentie,
} from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { formatteerLang, type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsVerzenddag as toetsVerzenddagVanBrief, type Verzenddagfout } from '../../kalender/domain/verzenddag.js';
import { zesWekenVanaf } from '../../kalender/domain/zes-weken.js';
import type { RedenAndereOuder } from './andere-ouder.js';
import { type Gezagsuitkomst, LEEFTIJDSGRENS } from './bevoegdheid.js';
import type { RedenWoonplaats } from './woonplaats.js';

// R-043 Het besluit (docs/context/jeugd/regels.md).
// - B-007, Awb art. 3:40 en 3:41 lid 1 [F]: een besluit werkt pas na bekendmaking aan de aanvrager, door toezending of
//   uitreiking. Via het portaal is vaststellen en bekendmaken één handeling [P]. Stemde de ouder daar niet mee in (art. 2:8), of is het kind twaalf, dan
//   gaat het besluit per post: vaststellen legt de tekst vast, en de dag van verzending maakt het bekend [P].
// - B-007 art. 3:45, 3:46, 3:47 lid 1 en 10:10 [F]: de rechtsmiddelen, de motivering, het wettelijk voorschrift en namens wie.
// - B-007 art. 6:7 en 6:8 lid 1 [F]: zes weken bezwaar, vanaf de dag na de bekendmaking. [A] De laatste dag schuift volgens
//   B-006, Atw art. 1 lid 1, zoals bij de Wmo; [Q] juridische toets.
// - De eenheden en frequenties: B-062, basisschema iJw 3.2.0 [F].
// - B-061 OP003 [F]: geen berichtenverkeer als dat de veiligheid ernstig in gevaar brengt; OP130 [F]: een telefoonnummer van de
//   ouder is als contactgegeven genoeg (R-044).
// - Alleen toekennen, in natura, en twee mensen voor voorbereiden en vaststellen: eigen productregel [P].

/** De versie van de vaste tekst; ze gaat mee in het besluit. */
export const SJABLOONVERSIE = '2026-12';

/** [F] B-062, `LDT_Eenheid` en `LDT_Frequentie`: dezelfde lijsten als bij de Wmo. */
export { EENHEDEN, FREQUENTIES };
export type { Eenheid, Frequentie };

/** [P] Grenzen tegen misbruik. */
export const MOTIVERING_MAX = 10_000;
export const REDEN_MAX = 500;
const TERUGSTUURREDEN_MAX = 2000;
const VOLUME_MAX = 9999;

/** Wat de jeugdconsulent invult; een concept mag onvolledig zijn. */
export interface Besluitinhoud {
  readonly aanbieder: string | null;
  /** Vrije tekst over een kind: nooit loggen, nooit in de audit. */
  readonly motivering: string | null;
  readonly ingangsdatum: Kalenderdatum | null;
  readonly einddatum: Kalenderdatum | null;
  readonly omvang: {
    readonly volume: number | null;
    readonly eenheid: Eenheid | null;
    readonly frequentie: Frequentie | null;
  };
  /** Niet null: de toewijzing gaat niet via het berichtenverkeer, met waarom. Vrije tekst: nooit loggen. */
  readonly redenNietViaBerichtenverkeer: string | null;
  /** Tien cijfers; alleen als de consulent dit het juiste contactgegeven vindt. Nooit loggen. */
  readonly telefoonOuder: string | null;
}

export const LEGE_BESLUITINHOUD: Besluitinhoud = {
  aanbieder: null,
  motivering: null,
  ingangsdatum: null,
  einddatum: null,
  omvang: { volume: null, eenheid: null, frequentie: null },
  redenNietViaBerichtenverkeer: null,
  telefoonOuder: null,
};

export interface Besluitinvoer {
  readonly aanbieder: string;
  readonly motivering: string;
  readonly ingangsdatum: string;
  readonly einddatum: string;
  readonly omvang: {
    readonly volume?: number | null | undefined;
    readonly eenheid?: string | undefined;
    readonly frequentie?: string | undefined;
  };
  readonly nietViaBerichtenverkeer?: boolean | undefined;
  /** Verplicht als `nietViaBerichtenverkeer` waar is; anders telt ze niet. */
  readonly redenNietViaBerichtenverkeer?: string | undefined;
  readonly telefoonOuder?: string | undefined;
}

/**
 * Vanaf deze dag beslist het college op grond van de Jeugdwet (B-089 [F]). Een ingangsdatum of einddatum daarvoor kan dus niet, en is
 * bijna altijd een typefout in het jaartal (R-043; AUD-047).
 */
const EERSTE_DAG_JEUGDWET = kalenderdatum('2015-01-01');

/** De invoerfouten, als vaste waarden (422 met `reden`). */
export type Besluitfout =
  | 'onbekende aanbieder'
  | 'motivering te lang'
  | 'ingangsdatum is geen datum'
  | 'einddatum is geen datum'
  | 'ingangsdatum voor 2015'
  | 'einddatum voor 2015'
  | 'einddatum voor de ingangsdatum'
  | 'volume is geen positief geheel getal'
  | 'eenheid staat niet in de lijst'
  | 'frequentie staat niet in de lijst'
  | Berichtkeuzefout;

/** De fouten in de keuzes over het bericht aan de aanbieder (R-044). */
export type Berichtkeuzefout = 'reden ontbreekt' | 'reden te lang' | 'geen Nederlands telefoonnummer';

const tekst = (waarde: string | undefined): string | null => waarde?.trim() || null;

function leesDag(waarde: string): Kalenderdatum | null | undefined {
  const dag = tekst(waarde);
  if (dag === null) return null;
  try {
    return kalenderdatum(dag);
  } catch {
    return undefined;
  }
}

/** Null als er niets is gekozen, undefined als het niet op de lijst staat. */
function kies<T extends string>(lijst: readonly T[], waarde: string | undefined): T | null | undefined {
  const keuze = tekst(waarde);
  return keuze === null ? null : lijst.find((w) => w === keuze);
}

/**
 * Een Nederlands nummer als tien cijfers, zonder spaties, streepjes en +31. Null als er niets is ingevuld, undefined als het
 * geen Nederlands nummer is.
 */
export function leesTelefoonnummer(waarde: string | undefined): string | null | undefined {
  const ingevuld = tekst(waarde);
  if (ingevuld === null) return null;
  const cijfers = ingevuld.replaceAll(/[\s().-]/g, '').replace(/^(?:\+|00)31/, '0');
  return /^0[1-9]\d{8}$/.test(cijfers) ? cijfers : undefined;
}

/** De vorm van een concept: leeg mag, fout niet. */
export function toetsBesluitinvoer(
  invoer: Besluitinvoer,
  /** De aanbieders met een product bij deze voorziening. */
  aanbieders: readonly string[],
): { readonly geldig: true; readonly inhoud: Besluitinhoud } | { readonly geldig: false; readonly fout: Besluitfout } {
  const fout = (f: Besluitfout) => ({ geldig: false, fout: f }) as const;
  const aanbieder = kies(aanbieders, invoer.aanbieder);
  if (aanbieder === undefined) return fout('onbekende aanbieder');
  const motivering = tekst(invoer.motivering);
  if (motivering !== null && motivering.length > MOTIVERING_MAX) return fout('motivering te lang');
  const ingangsdatum = leesDag(invoer.ingangsdatum);
  if (ingangsdatum === undefined) return fout('ingangsdatum is geen datum');
  if (ingangsdatum !== null && ingangsdatum < EERSTE_DAG_JEUGDWET) return fout('ingangsdatum voor 2015');
  const einddatum = leesDag(invoer.einddatum);
  if (einddatum === undefined) return fout('einddatum is geen datum');
  if (einddatum !== null && einddatum < EERSTE_DAG_JEUGDWET) return fout('einddatum voor 2015');
  if (ingangsdatum !== null && einddatum !== null && einddatum < ingangsdatum) {
    return fout('einddatum voor de ingangsdatum');
  }
  const volume = invoer.omvang.volume ?? null;
  if (volume !== null && (!Number.isInteger(volume) || volume < 1 || volume > VOLUME_MAX)) {
    return fout('volume is geen positief geheel getal');
  }
  const eenheid = kies(EENHEDEN, invoer.omvang.eenheid);
  if (eenheid === undefined) return fout('eenheid staat niet in de lijst');
  const frequentie = kies(FREQUENTIES, invoer.omvang.frequentie);
  if (frequentie === undefined) return fout('frequentie staat niet in de lijst');
  const reden = invoer.nietViaBerichtenverkeer ? tekst(invoer.redenNietViaBerichtenverkeer) : null;
  if (invoer.nietViaBerichtenverkeer && reden === null) return fout('reden ontbreekt');
  if (reden !== null && reden.length > REDEN_MAX) return fout('reden te lang');
  const telefoonOuder = leesTelefoonnummer(invoer.telefoonOuder);
  if (telefoonOuder === undefined) return fout('geen Nederlands telefoonnummer');
  return {
    geldig: true,
    inhoud: {
      aanbieder,
      motivering,
      ingangsdatum,
      einddatum,
      omvang: { volume, eenheid, frequentie },
      redenNietViaBerichtenverkeer: reden,
      telefoonOuder,
    },
  };
}

const VERPLICHT = ['aanbieder', 'ingangsdatum', 'einddatum', 'omvang', 'motivering'] as const;
export type Besluitdeel = (typeof VERPLICHT)[number];

/** Wat er nog moet voordat aanbieden kan, in de volgorde van het scherm. */
export const ontbreektInBesluit = (inhoud: Besluitinhoud): Besluitdeel[] =>
  VERPLICHT.filter((deel) =>
    deel === 'omvang' ? Object.values(inhoud.omvang).some((w) => w === null) : inhoud[deel] === null,
  );

export const BESLUITSTANDEN = [
  'geen concept',
  'concept',
  'wacht op vaststellen',
  'teruggestuurd',
  'vastgesteld, nog te versturen',
  'bekendgemaakt',
  'ingetrokken',
] as const;
export type Besluitstand = (typeof BESLUITSTANDEN)[number];

/** Namens wie de gemeente over jeugdhulp besluit (B-007 art. 10:3 en 10:10); null wat niet is ingesteld. */
export interface Ondertekening {
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
}

/** Zonder allebei biedt niemand iets aan en stelt niemand iets vast (R-043). */
export const isIngesteld = ({ functie, mandaatbesluit }: Ondertekening): boolean =>
  functie !== null && mandaatbesluit !== null;

/**
 * Wat is aangeboden, wordt vastgesteld (R-043): een aanbieding geldt voor de ondertekening van toen. Null is een aanbieding van vóór
 * migratie 0066; daarvan is niet bekend wat er gold, en dan verandert er niets aan.
 */
export const isOpHuidigeOndertekening = (aangebodenOp: Ondertekening | null, nu: Ondertekening): boolean =>
  aangebodenOp === null || (aangebodenOp.functie === nu.functie && aangebodenOp.mandaatbesluit === nu.mandaatbesluit);

/** De stand volgt uit wat er is gebeurd en staat nergens (ADR-0029). */
export function standVanBesluit(verloop: {
  /** De laatste versie van het concept; 0 als er nog geen is. */
  readonly versie: number;
  /** Is precies die versie aangeboden, met de laatste versie van de beoordeling, de ondertekening van nu en hetzelfde product, dat niet is gestopt? */
  readonly aangeboden: boolean;
  /** Stuurde de jeugdbesluitvormer precies die versie, met die beoordeling, terug? */
  readonly teruggestuurd: boolean;
  readonly vastgesteld: boolean;
  readonly bekendgemaakt: boolean;
  /** Trok de ouder de aanvraag in (R-049)? Dan komt er geen besluit. */
  readonly ingetrokken: boolean;
}): Besluitstand {
  if (verloop.ingetrokken) return 'ingetrokken';
  if (verloop.bekendgemaakt) return 'bekendgemaakt';
  if (verloop.vastgesteld) return 'vastgesteld, nog te versturen';
  if (verloop.versie === 0) return 'geen concept';
  // Zoals bij de Wmo: wijzigt de gemeente daarna de ondertekening of het product, of stopt het product, dan blijft teruggestuurd teruggestuurd.
  if (verloop.teruggestuurd) return 'teruggestuurd';
  return verloop.aangeboden ? 'wacht op vaststellen' : 'concept';
}

/** Waarom het besluit nog niet goed is, in vrije tekst over een kind: nooit loggen, nooit in de audit (R-043; AUD-066). */
export function toetsTerugstuurreden(
  invoer: string,
):
  | { readonly geldig: true; readonly reden: string }
  | { readonly geldig: false; readonly fout: 'reden ontbreekt' | 'reden te lang' } {
  const reden = invoer.trim();
  if (reden === '') return { geldig: false, fout: 'reden ontbreekt' };
  if (reden.length > TERUGSTUURREDEN_MAX) return { geldig: false, fout: 'reden te lang' };
  return { geldig: true, reden };
}

/** Waarom de gemeente deze ouder nu niets over het besluit laat weten (R-039). */
export type RedenBevoegdheid = 'aanvrager niet bevoegd' | 'gezagsbron niet bereikbaar';

export type RedenNietVaststellen =
  'eigen zaak' | 'gemeente niet ingesteld' | RedenBevoegdheid | RedenAndereOuder | RedenWoonplaats;

const BEVOEGDHEID: Readonly<Record<Gezagsuitkomst, RedenBevoegdheid | null>> = {
  bevoegd: null,
  'niet bevoegd': 'aanvrager niet bevoegd',
  'bron niet bereikbaar': 'gezagsbron niet bereikbaar',
};

export const redenVoorBevoegdheid = (uitkomst: Gezagsuitkomst): RedenBevoegdheid | null => BEVOEGDHEID[uitkomst];

/** Waarom een aangeboden concept niet kan worden vastgesteld, of null. De eerste reden telt. */
export function redenNietVaststellen(feiten: {
  /** Sloeg deze medewerker een versie van het concept op, of bood hij er een aan (V-J13)? */
  readonly eigenZaak: boolean;
  /** Heeft de gemeente voor Jeugd een functie en een mandaatbesluit ingesteld (B-007 art. 10:3 en 10:10)? */
  readonly ondertekend: boolean;
  /** De bevoegdheid van de aanvrager, op dit moment (R-039). */
  readonly bevoegdheid: Gezagsuitkomst;
  /** Wat er over de andere ouder nog in de weg staat (R-040). */
  readonly andereOuder: RedenAndereOuder | null;
  /** Wat er over de woonplaats van het kind nog in de weg staat (R-047). */
  readonly woonplaats: RedenWoonplaats | null;
}): RedenNietVaststellen | null {
  if (feiten.eigenZaak) return 'eigen zaak';
  if (!feiten.ondertekend) return 'gemeente niet ingesteld';
  return redenVoorBevoegdheid(feiten.bevoegdheid) ?? feiten.andereOuder ?? feiten.woonplaats;
}

/** Buiten de feestdagentabel een fout, geen gok (ADR-0015). */
export const laatsteDagVoorBezwaar = (bekendgemaakt: Kalenderdatum): Kalenderdatum =>
  zesWekenVanaf(bekendgemaakt).laatsteDag;

/** Wat het systeem invult; de consulent verandert het niet. */
export interface VasteTekst {
  readonly wettelijkVoorschrift: string;
  readonly rechtsmiddelen: string;
  /** Null als de gemeente geen functie heeft ingesteld. */
  readonly namens: string | null;
  readonly mandaatbesluit: string | null;
}

export function vasteTekst(gegevens: {
  /** De naam zoals ze in het besluit staat. */
  readonly gemeente: string;
  readonly functie: string | null;
  readonly mandaatbesluit: string | null;
}): VasteTekst {
  const college = `het college van burgemeester en wethouders van ${gegevens.gemeente}`;
  return {
    wettelijkVoorschrift: 'Jeugdwet, art. 2.3',
    rechtsmiddelen: `U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij ${college} (Awb, art. 6:7 en 3:45).`,
    namens: gegevens.functie === null ? null : `namens ${college}, ${gegevens.functie}`,
    mandaatbesluit: gegevens.mandaatbesluit,
  };
}

/** [F] B-007 art. 2:8 en 3:41: via het portaal alleen met instemming van de ouder, en anders per post. */
export type Bekendmakingskanaal = 'portaal' | 'post';

/**
 * [P] Is het kind twaalf, dan is het portaal dicht voor de ouder (R-039): een bericht daar kan hij niet openen, dus het besluit gaat per
 * post, ook als hij met het portaal instemde.
 */
export const kanaalVoor = (feiten: {
  /** Stemde de ouder in met berichten via het portaal? */
  readonly instemming: boolean;
  /** Op de dag van vaststellen; null als de geboortedatum niet bekend is. */
  readonly leeftijd: number | null;
}): Bekendmakingskanaal =>
  feiten.instemming && feiten.leeftijd !== null && feiten.leeftijd < LEEFTIJDSGRENS ? 'portaal' : 'post';

/** De vastgestelde tekst: een momentopname die nooit verandert. Zonder naam of ID van een medewerker. */
export interface VastgesteldJeugdbesluit {
  readonly sjabloonversie: string;
  /** De dag van vaststellen, in Nederlandse tijd; via het portaal ook de dag van bekendmaken. */
  readonly dagtekening: Kalenderdatum;
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: string;
  readonly kind: string;
  readonly aanbieder: string;
  /** De beslissing in één zin. */
  readonly besluit: string;
  readonly ingangsdatum: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  readonly omvang: { readonly volume: number; readonly eenheid: Eenheid; readonly frequentie: Frequentie };
  readonly motivering: string;
  readonly wettelijkVoorschrift: string;
  readonly rechtsmiddelen: string;
  readonly namens: string;
  readonly mandaatbesluit: string;
}

/** Het besluit zoals het is bekendgemaakt. */
export interface Jeugdbesluit extends VastgesteldJeugdbesluit {
  /** De laatste dag waarop bezwaar kan. */
  readonly bezwaarTot: Kalenderdatum;
}

export const VASTGESTELD_BESLUIT_VELDEN = [
  'sjabloonversie',
  'dagtekening',
  'aanvraagdatum',
  'voorziening',
  'kind',
  'aanbieder',
  'besluit',
  'ingangsdatum',
  'einddatum',
  'omvang',
  'motivering',
  'wettelijkVoorschrift',
  'rechtsmiddelen',
  'namens',
  'mandaatbesluit',
] as const satisfies readonly (keyof VastgesteldJeugdbesluit)[];

export const JEUGDBESLUIT_VELDEN = [
  ...VASTGESTELD_BESLUIT_VELDEN,
  'bezwaarTot',
] as const satisfies readonly (keyof Jeugdbesluit)[];

/** [F] B-007 art. 6:8 lid 1: de termijn voor bezwaar begint na de dag van bekendmaken. */
export const maakBekend = (besluit: VastgesteldJeugdbesluit, dag: Kalenderdatum): Jeugdbesluit => ({
  ...besluit,
  bezwaarTot: laatsteDagVoorBezwaar(dag),
});

/**
 * De dag waarop de brief op de post ging. [P] Niet voordat iemand de brief kon afdrukken: anders is het gezag niet getoetst.
 */
export function toetsVerzenddag(
  invoer: string,
  feiten: {
    readonly dagtekening: Kalenderdatum;
    /** De dagen waarop de consulent de brief kreeg. */
    readonly briefGeopendOp: readonly Kalenderdatum[];
    readonly vandaag: Kalenderdatum;
  },
):
  | { readonly geldig: true; readonly dag: Kalenderdatum }
  | { readonly geldig: false; readonly fout: Verzenddagfout | 'brief nog niet geopend' } {
  const toets = toetsVerzenddagVanBrief(invoer, feiten);
  if (toets.geldig && !feiten.briefGeopendOp.some((geopend) => geopend <= toets.dag)) {
    return { geldig: false, fout: 'brief nog niet geopend' };
  }
  return toets;
}

/** Undefined als een verplicht deel of de ondertekening ontbreekt; de use case weigert dan eerder met de reden. */
export function stelBesluitOp(
  vast: VasteTekst,
  /** De namen zoals ze in het besluit staan. */
  over: {
    readonly datumVanOntvangst: Kalenderdatum;
    readonly voorziening: string;
    readonly kind: string;
    readonly aanbieder: string;
  },
  inhoud: Besluitinhoud,
  dagtekening: Kalenderdatum,
): VastgesteldJeugdbesluit | undefined {
  const { motivering, ingangsdatum, einddatum } = inhoud;
  const { volume, eenheid, frequentie } = inhoud.omvang;
  const { namens, mandaatbesluit } = vast;
  if (motivering === null || ingangsdatum === null || einddatum === null) return undefined;
  if (volume === null || eenheid === null || frequentie === null) return undefined;
  if (inhoud.aanbieder === null || namens === null || mandaatbesluit === null) return undefined;
  return {
    sjabloonversie: SJABLOONVERSIE,
    dagtekening,
    aanvraagdatum: over.datumVanOntvangst,
    voorziening: over.voorziening,
    kind: over.kind,
    aanbieder: over.aanbieder,
    besluit:
      `Op uw aanvraag van ${formatteerLang(over.datumVanOntvangst)} kennen wij ${over.voorziening} toe voor ` +
      `${over.kind}, in natura: ${volume} ${eenheid} ${frequentie}, van ${formatteerLang(ingangsdatum)} tot en met ` +
      `${formatteerLang(einddatum)}, door ${over.aanbieder}.`,
    ingangsdatum,
    einddatum,
    omvang: { volume, eenheid, frequentie },
    motivering,
    wettelijkVoorschrift: vast.wettelijkVoorschrift,
    rechtsmiddelen: vast.rechtsmiddelen,
    namens,
    mandaatbesluit,
  };
}
