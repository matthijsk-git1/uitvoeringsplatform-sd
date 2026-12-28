import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanZaak, GEEN_CATEGORIE } from './bewaartermijn.js';
import { laatsteOordeel, plaatsOpDeLijst, type Vernietigingsoordeel } from './vernietigingslijst.js';

// R-036 Vernietigen en de verklaring (docs/context/archief/regels.md).
// - B-022, Archiefwet 2026 art. 5.3: vernietigen als de bewaartermijn voorbij is.
// - B-038, Archiefregeling 2026 art. 4.2: een verklaring van vernietiging, met welke documenten, uit welk systeem,
//   onder welke artikelen van het selectiebesluit en hoe.
// - Vernietigen alleen met een akkoord dat nog geldt, en wat de verklaring noemt: eigen productregel [P] (ST5 in
//   docs/ontwerp/plan-stap-10.md; ADR-0041).

/** Waarom het commando een zaak weigert te vernietigen. */
export type Weigerreden = 'geen akkoord' | 'niet aan de beurt' | 'toekenning loopt nog';

/**
 * De handeling in de audit bij een weigering, zoals elke weigering met ` geweigerd` aan het eind. De audit heeft geen
 * veld voor een reden: de reden staat in de uitvoer van het commando [P].
 */
export const HANDELING_BIJ_WEIGERING = 'vernietigen geweigerd';

export type Vernietigbesluit =
  | { readonly besluit: 'vernietigen'; readonly bewaring: BewaringVanZaak; readonly akkoord: Vernietigingsoordeel }
  | { readonly besluit: 'weigeren'; readonly reden: Weigerreden }
  /** De zaak staat niet op de lijst en niemand gaf akkoord: het commando heeft er niets mee te doen. */
  | { readonly besluit: 'overslaan' };

/**
 * R-036: een zaak wordt alleen vernietigd als ze vandaag op de vernietigingslijst staat, het laatste oordeel een
 * akkoord is en dat akkoord niet is vervallen (R-035). Staat ze op de lijst zonder zo'n akkoord, dan weigert het
 * commando met `geen akkoord`. Staat ze er niet op terwijl het laatste oordeel een akkoord is (de zaak veranderde
 * daarna, of ze heeft geen categorie meer), dan met `niet aan de beurt`. Loopt de toekenning nog, dan met
 * `toekenning loopt nog`: een akkoord van vóór die regel telt niet, ook niet als de toekenning daarna afloopt (AUD-085).
 */
export function besluitOverVernietigen(
  bewaring: BewaringVanZaak | typeof GEEN_CATEGORIE,
  toegekendTot: Kalenderdatum | null,
  oordelen: readonly Vernietigingsoordeel[],
  vandaag: Kalenderdatum,
): Vernietigbesluit {
  const plaats = plaatsOpDeLijst(bewaring, toegekendTot, oordelen, vandaag);
  if (!plaats.opDeLijst) {
    if (laatsteOordeel(oordelen, vandaag)?.oordeel !== 'akkoord') return { besluit: 'overslaan' };
    const reden = plaats.reden === 'toekenning loopt nog' ? plaats.reden : 'niet aan de beurt';
    return { besluit: 'weigeren', reden };
  }
  // Op de lijst staat een zaak alleen met een categorie.
  if (plaats.akkoord === null || bewaring === GEEN_CATEGORIE) return { besluit: 'weigeren', reden: 'geen akkoord' };
  return { besluit: 'vernietigen', bewaring, akkoord: plaats.akkoord };
}

/** De aanleiding van een vernietiging; "op verzoek" (B-001 art. 5.3.5) kan er later bij. */
export const AANLEIDING = 'termijn verstreken';

/** Hoe er vernietigd is [P]: verwijderd, niet onleesbaar gemaakt (R-036). */
export const WIJZE = 'verwijderd uit de database en de objectopslag, met alle versies';

/** De domeinen die vernietigen (ADR-0041, aanvulling 2026-12-27). Jeugd nog niet. */
export type VernietigendDomein = 'wmo' | 'inkomen';

/** Wat de verklaring van de bewaartermijn noemt, in elk domein gelijk. */
export interface TermijnVanZaak {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  /** In jaren of in weken, nooit allebei; alleen Inkomen kent een termijn in weken (B-052, 8.4.1). */
  readonly bewaartermijnJaren: number | null;
  readonly bewaartermijnWeken?: number | null;
  readonly grondslag: string;
  readonly laatsteWijziging: Kalenderdatum;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
}

/** De verklaring van vernietiging van één zaak (B-038 art. 4.2; ADR-0041). */
export interface Vernietigingsverklaring {
  /** Het nummer van de zaak: het ID van de melding, of bij Inkomen dat van de aanvraag. */
  readonly zaak: string;
  readonly domein: VernietigendDomein;
  readonly categorie: string;
  readonly omschrijving: string;
  /** In jaren of in weken, nooit allebei. */
  readonly bewaartermijnJaren: number | null;
  readonly bewaartermijnWeken: number | null;
  readonly grondslag: string;
  /** Vanaf wanneer de termijn liep; bij Inkomen de dag waarop het dossier sloot. */
  readonly laatsteWijziging: Kalenderdatum;
  readonly vroegsteDag: Kalenderdatum;
  readonly aanleiding: typeof AANLEIDING;
  /** Intern ID van de teamleider die akkoord gaf. */
  readonly akkoordDoor: string;
  /** ISO-tijdstip van het akkoord. */
  readonly akkoordOp: string;
  /** ISO-tijdstip van het vernietigen. */
  readonly vernietigdOp: string;
  readonly systeem: string;
  readonly versie: string;
  readonly wijze: string;
  readonly aantalDocumenten: number;
}

/**
 * De vaste velden van de verklaring. Een test bewaakt dat er geen veld bij komt: de verklaring noemt geen naam, geen
 * BSN, geen adres en geen tekst uit de zaak (R-036).
 */
export const VERKLARING_VELDEN = [
  'zaak',
  'domein',
  'categorie',
  'omschrijving',
  'bewaartermijnJaren',
  'bewaartermijnWeken',
  'grondslag',
  'laatsteWijziging',
  'vroegsteDag',
  'aanleiding',
  'akkoordDoor',
  'akkoordOp',
  'vernietigdOp',
  'systeem',
  'versie',
  'wijze',
  'aantalDocumenten',
] as const satisfies readonly (keyof Vernietigingsverklaring)[];

export function verklaringVoor(gegevens: {
  readonly zaak: string;
  readonly domein: VernietigendDomein;
  readonly bewaring: TermijnVanZaak;
  readonly akkoordDoor: string;
  readonly akkoordOp: string;
  readonly vernietigdOp: string;
  readonly systeem: string;
  readonly versie: string;
  readonly aantalDocumenten: number;
}): Vernietigingsverklaring {
  const { bewaring } = gegevens;
  return {
    zaak: gegevens.zaak,
    domein: gegevens.domein,
    categorie: bewaring.categorie.nummer,
    omschrijving: bewaring.categorie.omschrijving,
    bewaartermijnJaren: bewaring.bewaartermijnJaren,
    bewaartermijnWeken: bewaring.bewaartermijnWeken ?? null,
    grondslag: bewaring.grondslag,
    laatsteWijziging: bewaring.laatsteWijziging,
    vroegsteDag: bewaring.vroegsteDagVanVernietigen,
    aanleiding: AANLEIDING,
    akkoordDoor: gegevens.akkoordDoor,
    akkoordOp: gegevens.akkoordOp,
    vernietigdOp: gegevens.vernietigdOp,
    systeem: gegevens.systeem,
    versie: gegevens.versie,
    wijze: WIJZE,
    aantalDocumenten: gegevens.aantalDocumenten,
  };
}
