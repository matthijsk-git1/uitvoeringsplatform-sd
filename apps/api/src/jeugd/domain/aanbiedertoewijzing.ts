import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import type { RelatieInBericht, Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { dagInNederland, tijdInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Besluitinhoud, Eenheid, Frequentie } from './besluit.js';

// R-044 en R-045 De toewijzing aan de aanbieder (docs/context/jeugd/regels.md; ADR-0044).
// - Eén toewijzing per toekenning, met een nummer uit de reeks van Jeugd (B-061 TR332 [F]). Ze verandert nooit.
// - In het bericht staan het kind, het product, de periode, de omvang en de aanvrager als gezagsdrager (B-061 OP001 en OP002
//   [F]). Niets over de hulpvraag, de beoordeling, de motivering of de andere ouder: die komen hier niet binnen.
// - Van de ouder een naam en één contactgegeven (OP130 [F]): het telefoonnummer dat de consulent koos, of anders het adres, maar
//   alleen als het ook het adres van het kind is (OP076 [F]; eigen productregel [P]).
// - Wat er mist, komt als lijst terug, zodat de consulent het al vóór het besluit ziet [P].

export interface Aanbiedertoewijzing {
  readonly id: string;
  readonly aanvraag: string;
  readonly toewijzingsnummer: number;
  readonly aanbieder: string;
  readonly categorie: string;
  readonly code: string;
  /** ISO-tijdstip van bekendmaken. */
  readonly toegewezenOp: string;
  readonly ingangsdatum: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  readonly omvang: { readonly volume: number; readonly eenheid: Eenheid; readonly frequentie: Frequentie };
  /** Niet null: er is een toewijzing, maar geen bericht (B-061 OP003 [F]). */
  readonly redenNietViaBerichtenverkeer: string | null;
  /** Na een verwijzing (R-114): de referentie uit het verzoek van de aanbieder; anders null. */
  readonly referentieAanbieder: string | null;
  /**
   * Na een verwijzing (R-114): de ouder die als gezagsdrager meegaat (persoon-ID), of null als de aanbieder hem al kent. Null bij een aanvraag van een ouder: dan
   * gaat de aanvrager mee.
   */
  readonly gezagsdrager: string | null;
}

/** Wat de gemeente bij een voorziening en een aanbieder heeft ingesteld. */
export interface Jeugdproduct extends Aanbod {
  /** De synthetische AGB-code, acht cijfers. */
  readonly agbCode: string;
}

/** Undefined als de inhoud niet volledig is; aanbieden toetst dat eerder. */
export function maakAanbiedertoewijzing(
  bij: Pick<Aanbiedertoewijzing, 'id' | 'aanvraag' | 'toewijzingsnummer' | 'toegewezenOp'> &
    Partial<Pick<Aanbiedertoewijzing, 'referentieAanbieder' | 'gezagsdrager'>>,
  { aanbieder, categorie, code }: Aanbod,
  { ingangsdatum, einddatum, omvang, redenNietViaBerichtenverkeer }: Besluitinhoud,
): Aanbiedertoewijzing | undefined {
  const { volume, eenheid, frequentie } = omvang;
  if (ingangsdatum === null || einddatum === null) return undefined;
  if (volume === null || eenheid === null || frequentie === null) return undefined;
  return {
    referentieAanbieder: null,
    gezagsdrager: null,
    ...bij,
    aanbieder,
    categorie,
    code,
    ingangsdatum,
    einddatum,
    omvang: { volume, eenheid, frequentie },
    redenNietViaBerichtenverkeer,
  };
}

/** Iemand zoals de BRP hem kent, voor zover het bericht dat nodig heeft. */
export interface PersoonVoorBericht {
  readonly geboortedatum: string;
  readonly geslacht: 'man' | 'vrouw' | 'onbekend';
  readonly voornamen: string;
  readonly voorvoegsel?: string | undefined;
  readonly geslachtsnaam: string;
  readonly straat: string;
  readonly huisnummer: number;
  readonly huisletter?: string | undefined;
  readonly postcode: string;
  readonly plaats: string;
}

/** Wat er mist om een geldig bericht te maken; vaste waarden, zonder gegevens. */
export const BERICHTGEBREKEN = [
  'gemeente niet ingesteld',
  'kind niet in de BRP',
  'naam van het kind',
  'adres van het kind',
  'ouder zonder BSN',
  'ouder niet in de BRP',
  'naam van de ouder',
  'contactgegeven van de ouder',
  'gezagsdrager kiezen',
  'bericht niet geldig',
] as const;
export type Berichtgebrek = (typeof BERICHTGEBREKEN)[number];

const gevuld = (...waarden: readonly string[]): boolean => waarden.every((w) => w.trim() !== '');
const heeftAdres = (p: PersoonVoorBericht): boolean => gevuld(p.straat, p.postcode, p.plaats) && p.huisnummer > 0;

const naamVan = (p: PersoonVoorBericht) => ({
  geslachtsnaam: p.geslachtsnaam,
  voorvoegsel: p.voorvoegsel,
  voornamen: gevuld(p.voornamen) ? p.voornamen : undefined,
});
const adresVan = ({ straat, huisnummer, huisletter, postcode, plaats }: PersoonVoorBericht) => ({
  straat,
  huisnummer,
  huisletter,
  postcode,
  plaats,
});

const zelfdeAdres = (a: PersoonVoorBericht, b: PersoonVoorBericht): boolean =>
  JSON.stringify(Object.values(adresVan(a))) === JSON.stringify(Object.values(adresVan(b)));

/** Staat deze ouder volgens de BRP op het adres van het kind? */
export const woontBij = (ouder: PersoonVoorBericht, kind: PersoonVoorBericht): boolean =>
  heeftAdres(ouder) && zelfdeAdres(kind, ouder);

/** [A] Alleen Nederlandse nummers; het landnummer "vanuit Nederland benaderd" (B-062) is dan 0031. */
const LANDNUMMER = '0031';

/**
 * Een nummer binnen het bericht: de standaard vraagt een nummer voor elke relatie (B-062, `LDT_Persoonsid`) en zegt niet welk.
 * [P] Geen BSN: de aanbieder heeft dat van de ouder niet nodig. [Q] Servicedesk iStandaarden.
 */
const NUMMER_VAN_DE_OUDER = '1';

/** Wie er in het bericht komt; undefined wat er niet is. */
export interface Betrokkenen {
  readonly kind: { readonly bsn: string; readonly gegevens: PersoonVoorBericht | undefined };
  /** Null als de aanbieder de gezagsdrager al kent (R-114; B-061 OP002x1 [F]): dan noemt het bericht geen ouder. */
  readonly ouder: { readonly bsn: string | null; readonly gegevens: PersoonVoorBericht | undefined } | null;
  /** Het nummer dat de consulent als contactgegeven koos, tien cijfers. */
  readonly telefoonOuder: string | null;
}

export function stelToewijzingsberichtOp(
  toewijzing: Aanbiedertoewijzing,
  /** Per bericht: de afzender, de aanbieder, een nieuwe identificatie en de dag waarop het is gemaakt. */
  bericht: Pick<Toewijzingsbericht, 'afzender' | 'ontvanger' | 'identificatie' | 'dagtekening'>,
  { kind, ouder, telefoonOuder }: Betrokkenen,
): { readonly bericht: Toewijzingsbericht } | { readonly ontbreekt: readonly Berichtgebrek[] } {
  const ontbreekt: Berichtgebrek[] = [];
  if (kind.gegevens === undefined) ontbreekt.push('kind niet in de BRP');
  else {
    if (!gevuld(kind.gegevens.geslachtsnaam)) ontbreekt.push('naam van het kind');
    if (!heeftAdres(kind.gegevens)) ontbreekt.push('adres van het kind');
  }
  const relatie = ouder && ouderInBericht(kind.gegevens, ouder, telefoonOuder);
  if (relatie && 'ontbreekt' in relatie) ontbreekt.push(...relatie.ontbreekt);
  if (kind.gegevens === undefined || ontbreekt.length > 0) return { ontbreekt };
  const { geboortedatum, geslacht } = kind.gegevens;
  const { toewijzingsnummer, categorie, code, toegewezenOp, ingangsdatum, einddatum, omvang } = toewijzing;
  const { referentieAanbieder } = toewijzing;
  return {
    bericht: {
      ...bericht,
      client: { bsn: kind.bsn, geboortedatum, geslacht, naam: naamVan(kind.gegevens), adres: adresVan(kind.gegevens) },
      ...(relatie && 'relatie' in relatie
        ? { relaties: [relatie.relatie] }
        : { relaties: [], gezagsdragerBekend: true }),
      product: {
        toewijzingsnummer,
        ...(referentieAanbieder !== null && { referentieAanbieder }),
        categorie,
        code,
        toewijzingsdatum: dagInNederland(toegewezenOp),
        toewijzingstijd: tijdInNederland(toegewezenOp),
        ingangsdatum,
        einddatum,
        omvang,
      },
    },
  };
}

/** De ouder zoals hij in het bericht staat, of wat daarvoor mist. Zonder het kind is er geen adres om mee te vergelijken. */
function ouderInBericht(
  kind: PersoonVoorBericht | undefined,
  { bsn, gegevens }: NonNullable<Betrokkenen['ouder']>,
  telefoon: string | null,
): { readonly relatie: RelatieInBericht } | { readonly ontbreekt: readonly Berichtgebrek[] } {
  if (bsn === null) return { ontbreekt: ['ouder zonder BSN'] };
  if (gegevens === undefined) return { ontbreekt: ['ouder niet in de BRP'] };
  const ontbreekt: Berichtgebrek[] = gevuld(gegevens.geslachtsnaam) ? [] : ['naam van de ouder'];
  if (kind !== undefined && telefoon === null && !woontBij(gegevens, kind))
    ontbreekt.push('contactgegeven van de ouder');
  if (ontbreekt.length > 0) return { ontbreekt };
  return {
    relatie: {
      nummer: NUMMER_VAN_DE_OUDER,
      soort: 'ouder',
      naam: naamVan(gegevens),
      contact:
        telefoon === null ? { adres: adresVan(gegevens) } : { telefoon: { landnummer: LANDNUMMER, nummer: telefoon } },
    },
  };
}

/** Waarom een toewijzing een mens nodig heeft (R-044, R-045). */
export const TOEWIJZINGSREDENEN = [
  'afgekeurd',
  'uitgebleven',
  'niet verzonden',
  'gezagsdrager veranderd',
  'bron niet bereikbaar',
  'contactgegeven beoordelen',
  'niet via het berichtenverkeer',
  'bericht niet geldig',
] as const;
export type Toewijzingsreden = (typeof TOEWIJZINGSREDENEN)[number];

/**
 * R-044 Bij deze redenen staat het bericht nog klaar en probeert het systeem het zelf. De taak gaat vanzelf weg als het bericht weg is,
 * en niet eerder: anders wacht de toegekende hulp zonder dat iemand het ziet (AUD-027).
 */
export const REDENEN_DIE_VANZELF_VERDWIJNEN = [
  'niet verzonden',
  'gezagsdrager veranderd',
  'bron niet bereikbaar',
] as const satisfies readonly Toewijzingsreden[];
export const verdwijntVanzelf = (reden: string): boolean => REDENEN_DIE_VANZELF_VERDWIJNEN.some((r) => r === reden);

/** De reden als er bij het bekendmaken geen bericht kwam. */
export const redenZonderBericht = (ontbreekt: readonly Berichtgebrek[]): Toewijzingsreden =>
  ontbreekt.every((o) => o === 'contactgegeven van de ouder') ? 'contactgegeven beoordelen' : 'bericht niet geldig';

/**
 * Naast de vijf standen van R-045: `geen bericht`, er is een toewijzing maar er is niets klaargezet, en `ingetrokken`, de consulent rondde
 * de toewijzing zelf af terwijl het bericht nog klaarstond (R-044).
 */
export const TOEWIJZINGSSTANDEN = [
  'geen bericht',
  'klaargezet',
  'verzonden',
  'geaccepteerd',
  'afgekeurd',
  'uitgebleven',
  'ingetrokken',
] as const;
export type Toewijzingsstand = (typeof TOEWIJZINGSSTANDEN)[number];

/** Eén bericht met wat ermee gebeurde. */
export interface BerichtMetVerloop {
  readonly id: string;
  readonly aangenomen: boolean;
  /** ISO-tijdstip, of null als er nog geen poging was. */
  readonly laatstePogingOp: string | null;
  /** Wanneer de laatste poging begon waarvan niet vaststaat of het bericht aankwam (R-045, AUD-044), of null. */
  readonly uitkomstOnbekendOp: string | null;
  /** Trok de consulent het in voordat het werd aangenomen? Dan gaat het nooit meer weg (R-044). */
  readonly ingetrokken: boolean;
  readonly retour: {
    readonly uitkomst: 'goedgekeurd' | 'afgekeurd';
    readonly codes: readonly string[];
    /** ISO-tijdstip. */
    readonly ontvangenOp: string;
  } | null;
}

export interface Toewijzingstaak {
  readonly id: string;
  /** Null als er geen bericht kon of mocht komen. */
  readonly bericht: string | null;
  readonly reden: Toewijzingsreden;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Hoe het met een toewijzing ging, in volgorde van tijd. */
export interface Toewijzingsverloop<B extends BerichtMetVerloop = BerichtMetVerloop> {
  readonly berichten: readonly B[];
  readonly taken: readonly Toewijzingstaak[];
}

/** De stand van het nieuwste bericht; een laat antwoord op een ouder bericht verandert hem niet (V-J19). */
export function standVanToewijzing({ berichten, taken }: Toewijzingsverloop): Toewijzingsstand {
  const laatste = berichten.at(-1);
  if (laatste === undefined) return 'geen bericht';
  if (laatste.retour !== null) return laatste.retour.uitkomst === 'goedgekeurd' ? 'geaccepteerd' : 'afgekeurd';
  if (laatste.ingetrokken) return 'ingetrokken';
  if (!laatste.aangenomen) return 'klaargezet';
  // De verzender stelde vast dat de retourtermijn voorbij is; hier wordt niet nog eens gerekend.
  return taken.some((t) => t.bericht === laatste.id && t.reden === 'uitgebleven') ? 'uitgebleven' : 'verzonden';
}

/** Is de reden achterhaald door wat er daarna met hetzelfde bericht gebeurde? */
function achterhaald({ reden, tijdstip }: Toewijzingstaak, bericht: BerichtMetVerloop | undefined): boolean {
  switch (reden) {
    case 'uitgebleven':
      return bericht?.retour?.uitkomst === 'goedgekeurd';
    case 'niet verzonden':
      return bericht?.aangenomen ?? false;
    case 'gezagsdrager veranderd':
    case 'bron niet bereikbaar':
      // Is het bericht aangenomen, dan is er niets meer in te trekken. De tijd van de poging zegt dat niet altijd: twee verzenders kunnen
      // tegelijk lopen, en een poging heeft de tijd waarop haar ronde begon.
      if (bericht?.aangenomen) return true;
      // Bij een poging was de toets goed.
      return bericht?.laatstePogingOp != null && Date.parse(bericht.laatstePogingOp) > Date.parse(tijdstip);
    default:
      return false;
  }
}

/** De laatste taak bij dit bericht, zolang de reden nog geldt; ook als de consulent haar al afsloot. */
const geldendeTaak = (taken: readonly Toewijzingstaak[], bericht: BerichtMetVerloop | undefined) => {
  const laatste = taken.filter((t) => t.bericht === (bericht?.id ?? null)).at(-1);
  return laatste === undefined || achterhaald(laatste, bericht) ? undefined : laatste;
};

/**
 * De taak die nu openstaat. Ze vervalt vanzelf als er een nieuwer bericht is, als het alsnog goed kwam of als de consulent het bericht
 * introk. Een andere afsluiting telt niet zolang het bericht nog wacht; van vóór AUD-027 kunnen die er staan.
 */
export function openToewijzingstaak(
  { berichten, taken }: Toewijzingsverloop,
  /** De ID's van de taken die de consulent afsloot. */
  afgesloten: readonly string[],
): Toewijzingstaak | null {
  const laatste = berichten.at(-1);
  if (laatste?.ingetrokken) return null;
  const taak = geldendeTaak(taken, laatste);
  if (taak === undefined) return null;
  return afgesloten.includes(taak.id) && !verdwijntVanzelf(taak.reden) ? null : taak;
}

/** Is dit nieuws? Dezelfde reden nog een keer is geen nieuwe taak, ook niet als de consulent de vorige afsloot. */
export const isNieuweReden = (
  taken: readonly Toewijzingstaak[],
  bericht: BerichtMetVerloop,
  reden: Toewijzingsreden,
): boolean => geldendeTaak(taken, bericht)?.reden !== reden;

const NIEUW_BERICHT_HELPT: readonly Toewijzingsreden[] = [
  'afgekeurd',
  'uitgebleven',
  'contactgegeven beoordelen',
  'bericht niet geldig',
];

/**
 * Kan de consulent bij deze taak een nieuw bericht maken? Wacht er al een, dan biedt het systeem dat zelf aan; een tweede ernaast
 * zou de aanbieder dubbel bereiken.
 */
export const magOpnieuwVersturen = (taak: Toewijzingstaak | null): boolean =>
  taak !== null && NIEUW_BERICHT_HELPT.includes(taak.reden);

/**
 * R-044 Kan de consulent bij deze taak het wachtende bericht intrekken en de toewijzing zelf afronden? Alleen zolang het bericht nog
 * klaarstaat; is het weg, dan heeft de aanbieder het. [P]
 */
export const magZelfAfronden = (taak: Toewijzingstaak | null): taak is Toewijzingstaak & { readonly bericht: string } =>
  taak !== null && taak.bericht !== null && verdwijntVanzelf(taak.reden);
