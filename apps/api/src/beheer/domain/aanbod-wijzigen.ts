import {
  type Aanbod,
  geldendOp,
  geplandNa,
  isGestopt,
  isNogNietIngegaan,
  isOpHuidigAanbod,
  isZelfdeAanbod,
  periodenUit,
  type Productperiode,
  type Productrij,
  voorHulpOp,
  vroegsteLaatsteDag,
} from '../../berichtenverkeer/domain/aanbod.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { WMO_PRODUCTCATEGORIEEN } from '../../wmo-aanvraag/domain/productcategorie.js';
import { type Beheerfout, toetsNaam } from './beheer.js';

// R-075 De beheerder beheert welke aanbieder welke hulp levert (docs/context/wmo-melding/regels.md; ADR-0052, tweede aanvulling 2026-12-28; akkoord van
// Matthijs op 2026-12-28). Eigen productregel [P]. Een wijziging wordt hier een rij om vast te leggen, of een weigering. Er gaat nooit iets weg.
// Vandaag en een nieuw ID komen binnen als parameter.

/** De productcategorie van ambulante jeugdhulp (B-062 [F]); een andere kent de PoC niet (R-037 van jeugd). */
const JEUGDCATEGORIE = '45';
/** De tabelwaarden in het bericht: een AGB-code (B-002) en een productcode (B-056 en B-062) [F]. */
const AGB_CODE = /^[0-9]{8}$/;
const PRODUCTCODE = /^[A-Za-z0-9]{1,5}$/;

export interface Aanbieder {
  readonly id: string;
  readonly naam: string;
  readonly agbCode: string;
  readonly laatsteDag: Kalenderdatum | null;
}

export interface Voorziening {
  readonly id: string;
  readonly naam: string;
  /** Hoeveel aanvragen er zijn, en hoeveel daarvan nog zonder besluit. */
  readonly aanvragen: number;
  readonly zonderBesluit: number;
}

/** Waar een product bij hoort: bij de Wmo een voorziening, bij Jeugd een aanbieder. */
export type Productvan =
  { readonly domein: 'wmo'; readonly voorziening: string } | { readonly domein: 'jeugd'; readonly aanbieder: string };

export type VastgelegdProduct = Productrij & { readonly van: Productvan };

/** Het aanbod van een gemeente, met alles wat er ooit over de producten is vastgelegd. */
export interface Aanbodstand {
  readonly aanbieders: readonly Aanbieder[];
  /** De voorzieningen van de Wmo; die van Jeugd zijn voor elke gemeente gelijk. */
  readonly voorzieningen: readonly Voorziening[];
  readonly producten: readonly VastgelegdProduct[];
  /** Of de gemeente het platform voor Jeugd gebruikt (R-023). */
  readonly jeugd: boolean;
}

export type Aanbodwijziging =
  | { readonly soort: 'aanbieder toevoegen'; readonly naam: string; readonly agbCode: string }
  | { readonly soort: 'aanbieder hernoemen'; readonly aanbieder: string; readonly naam: string }
  | {
      readonly soort: 'laatste dag aanbieder';
      readonly aanbieder: string;
      /** Null haalt de laatste dag weg. */
      readonly laatsteDag: Kalenderdatum | null;
    }
  | ({ readonly soort: 'voorziening toevoegen'; readonly naam: string; readonly ingangsdag: Kalenderdatum } & Aanbod)
  | { readonly soort: 'voorziening hernoemen'; readonly voorziening: string; readonly naam: string }
  | ({
      readonly soort: 'product wijzigen';
      readonly voorziening: string;
      readonly ingangsdag: Kalenderdatum;
    } & Aanbod)
  | {
      readonly soort: 'jeugdproduct wijzigen';
      readonly aanbieder: string;
      readonly code: string;
      readonly ingangsdag: Kalenderdatum;
    }
  | { readonly soort: 'laatste dag product'; readonly van: Productvan; readonly laatsteDag: Kalenderdatum | null }
  | { readonly soort: 'geplande wijziging intrekken'; readonly van: Productvan; readonly ingangsdag: Kalenderdatum };

/** Een product om vast te leggen; het nummer geeft de database. */
export interface NieuwProduct extends Aanbod {
  readonly van: Productvan;
  readonly geldtVan: Kalenderdatum;
  readonly laatsteDag: Kalenderdatum | null;
  readonly ingetrokken: boolean;
}

/** Wat de opslag doet, in deze volgorde. */
export type Vastlegging =
  | { readonly wat: 'nieuwe aanbieder'; readonly id: string; readonly naam: string; readonly agbCode: string }
  | {
      readonly wat: 'aanbieder';
      readonly id: string;
      readonly naam?: string;
      readonly laatsteDag?: Kalenderdatum | null;
    }
  | { readonly wat: 'nieuwe voorziening'; readonly id: string; readonly naam: string }
  | { readonly wat: 'voorziening'; readonly id: string; readonly naam: string }
  | { readonly wat: 'product'; readonly product: NieuwProduct };

export type Aanbodtoets =
  | { readonly weigering: 'niet gevonden' | Beheerfout }
  /** `over`: het ID waar de wijziging over gaat. */
  | { readonly over: string; readonly vastleggingen: readonly Vastlegging[] };

const isZelfdeProduct = (a: Productvan, b: Productvan): boolean =>
  a.domein === 'wmo'
    ? b.domein === 'wmo' && a.voorziening === b.voorziening
    : b.domein === 'jeugd' && a.aanbieder === b.aanbieder;

export const idVan = (van: Productvan): string => (van.domein === 'wmo' ? van.voorziening : van.aanbieder);

/** Wat er wanneer geldt voor dit product. */
export const periodenVan = (stand: Aanbodstand, van: Productvan): Productperiode[] =>
  periodenUit(stand.producten.filter((p) => isZelfdeProduct(p.van, van)));

const bestaat = (stand: Aanbodstand, van: Productvan): boolean =>
  van.domein === 'wmo'
    ? stand.voorzieningen.some((v) => v.id === van.voorziening)
    : stand.aanbieders.some((a) => a.id === van.aanbieder);

export const zoekvorm = (naam: string) => naam.toLocaleLowerCase('nl');

/** Een andere voorziening met deze naam: een inwoner kan ze dan niet uit elkaar houden. */
const naamBestaat = (stand: Aanbodstand, naam: string, behalve?: string): boolean =>
  stand.voorzieningen.some((v) => v.id !== behalve && zoekvorm(v.naam) === zoekvorm(naam));

const isAanbod = (waarde: Aanbod | 'niet gevonden' | Beheerfout): waarde is Aanbod => typeof waarde === 'object';

/** Het product zelf en wie het levert, los van wat er al gold. */
function toetsProduct(
  stand: Aanbodstand,
  domein: Productvan['domein'],
  { aanbieder, categorie, code }: Aanbod,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Aanbod | 'niet gevonden' | Beheerfout {
  const wie = stand.aanbieders.find((a) => a.id === aanbieder);
  if (wie === undefined) return 'niet gevonden';
  if (domein === 'wmo' && !WMO_PRODUCTCATEGORIEEN.some((c) => c.code === categorie)) return 'productcategorie ongeldig';
  const schoon = code.trim();
  if (!PRODUCTCODE.test(schoon)) return 'productcode ongeldig';
  if (ingangsdag < vandaag) return 'dag in het verleden';
  if (isGestopt(wie.laatsteDag, ingangsdag)) return 'aanbieder gestopt';
  return { aanbieder, categorie, code: schoon };
}

function wijzigProduct(
  stand: Aanbodstand,
  van: Productvan,
  nieuw: Aanbod,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Aanbodtoets {
  if (!bestaat(stand, van)) return { weigering: 'niet gevonden' };
  if (van.domein === 'jeugd' && !stand.jeugd) return { weigering: 'domein staat uit' };
  const product = toetsProduct(stand, van.domein, nieuw, ingangsdag, vandaag);
  if (!isAanbod(product)) return { weigering: product };
  const dan = geldendOp(periodenVan(stand, van), ingangsdag);
  // Hetzelfde product na een laatste dag weer laten leveren, verandert wel iets.
  if (dan !== undefined && dan.laatsteDag === null && isZelfdeAanbod(dan, product)) {
    return { weigering: 'niets veranderd' };
  }
  return {
    over: idVan(van),
    vastleggingen: [
      { wat: 'product', product: { ...product, van, geldtVan: ingangsdag, laatsteDag: null, ingetrokken: false } },
    ],
  };
}

function laatsteDagVanProduct(
  stand: Aanbodstand,
  van: Productvan,
  laatsteDag: Kalenderdatum | null,
  vandaag: Kalenderdatum,
): Aanbodtoets {
  if (!bestaat(stand, van)) return { weigering: 'niet gevonden' };
  const perioden = periodenVan(stand, van);
  const nu = geldendOp(perioden, vandaag);
  if (nu === undefined) return { weigering: 'geen product' };
  if (laatsteDag !== null && laatsteDag < vandaag) return { weigering: 'dag in het verleden' };
  if (nu.laatsteDag === laatsteDag) return { weigering: 'niets veranderd' };
  const straks = geplandNa(perioden, vandaag)[0];
  // Vanaf de ingangsdag geldt toch al iets anders; een laatste dag erna zou niets betekenen.
  if (laatsteDag !== null && straks !== undefined && straks.van !== null && straks.van <= laatsteDag) {
    return { weigering: 'wijziging eerder gepland' };
  }
  const { aanbieder, categorie, code } = nu;
  return {
    over: idVan(van),
    vastleggingen: [
      {
        wat: 'product',
        product: { van, aanbieder, categorie, code, geldtVan: vandaag, laatsteDag, ingetrokken: false },
      },
    ],
  };
}

function trekIn(stand: Aanbodstand, van: Productvan, ingangsdag: Kalenderdatum, vandaag: Kalenderdatum): Aanbodtoets {
  if (!bestaat(stand, van)) return { weigering: 'niet gevonden' };
  const gepland = geplandNa(periodenVan(stand, van), vandaag).find((p) => p.van === ingangsdag);
  if (gepland === undefined) return { weigering: 'geen geplande wijziging' };
  const { aanbieder, categorie, code } = gepland;
  return {
    over: idVan(van),
    vastleggingen: [
      {
        wat: 'product',
        product: { van, aanbieder, categorie, code, geldtVan: ingangsdag, laatsteDag: null, ingetrokken: true },
      },
    ],
  };
}

function wijzigAanbieder(
  stand: Aanbodstand,
  wijziging: Extract<Aanbodwijziging, { soort: 'aanbieder hernoemen' | 'laatste dag aanbieder' }>,
  vandaag: Kalenderdatum,
): Aanbodtoets {
  const nu = stand.aanbieders.find((a) => a.id === wijziging.aanbieder);
  if (nu === undefined) return { weigering: 'niet gevonden' };
  if (wijziging.soort === 'aanbieder hernoemen') {
    const toets = toetsNaam(wijziging.naam);
    if (!toets.geldig) return { weigering: toets.fout };
    if (toets.naam === nu.naam) return { weigering: 'niets veranderd' };
    return { over: nu.id, vastleggingen: [{ wat: 'aanbieder', id: nu.id, naam: toets.naam }] };
  }
  const { laatsteDag } = wijziging;
  if (laatsteDag !== null && laatsteDag < vandaag) return { weigering: 'dag in het verleden' };
  if (laatsteDag === nu.laatsteDag) return { weigering: 'niets veranderd' };
  return { over: nu.id, vastleggingen: [{ wat: 'aanbieder', id: nu.id, laatsteDag }] };
}

function hernoemVoorziening(stand: Aanbodstand, voorziening: string, naam: string): Aanbodtoets {
  const nu = stand.voorzieningen.find((v) => v.id === voorziening);
  if (nu === undefined) return { weigering: 'niet gevonden' };
  if (nu.aanvragen > 0) return { weigering: 'voorziening al aangevraagd' };
  const toets = toetsNaam(naam);
  if (!toets.geldig) return { weigering: toets.fout };
  if (toets.naam === nu.naam) return { weigering: 'niets veranderd' };
  if (naamBestaat(stand, toets.naam, nu.id)) return { weigering: 'naam bestaat al' };
  return { over: nu.id, vastleggingen: [{ wat: 'voorziening', id: nu.id, naam: toets.naam }] };
}

/** Wat er wordt vastgelegd, of waarom het niet kan. */
export function toetsWijziging(
  stand: Aanbodstand,
  wijziging: Aanbodwijziging,
  { vandaag, nieuwId }: { readonly vandaag: Kalenderdatum; readonly nieuwId: string },
): Aanbodtoets {
  switch (wijziging.soort) {
    case 'aanbieder toevoegen': {
      const toets = toetsNaam(wijziging.naam);
      if (!toets.geldig) return { weigering: toets.fout };
      const agbCode = wijziging.agbCode.trim();
      if (!AGB_CODE.test(agbCode)) return { weigering: 'agb-code ongeldig' };
      if (stand.aanbieders.some((a) => a.agbCode === agbCode)) return { weigering: 'agb-code bestaat al' };
      const id = `aanbieder-${nieuwId}`;
      return { over: id, vastleggingen: [{ wat: 'nieuwe aanbieder', id, naam: toets.naam, agbCode }] };
    }
    case 'aanbieder hernoemen':
    case 'laatste dag aanbieder':
      return wijzigAanbieder(stand, wijziging, vandaag);
    case 'voorziening toevoegen': {
      const toets = toetsNaam(wijziging.naam);
      if (!toets.geldig) return { weigering: toets.fout };
      if (naamBestaat(stand, toets.naam)) return { weigering: 'naam bestaat al' };
      const { ingangsdag } = wijziging;
      const product = toetsProduct(stand, 'wmo', wijziging, ingangsdag, vandaag);
      if (!isAanbod(product)) return { weigering: product };
      const id = `voorziening-${nieuwId}`;
      const van = { domein: 'wmo', voorziening: id } as const;
      return {
        over: id,
        vastleggingen: [
          { wat: 'nieuwe voorziening', id, naam: toets.naam },
          { wat: 'product', product: { ...product, van, geldtVan: ingangsdag, laatsteDag: null, ingetrokken: false } },
        ],
      };
    }
    case 'voorziening hernoemen':
      return hernoemVoorziening(stand, wijziging.voorziening, wijziging.naam);
    case 'product wijzigen': {
      const { voorziening, ingangsdag } = wijziging;
      return wijzigProduct(stand, { domein: 'wmo', voorziening }, wijziging, ingangsdag, vandaag);
    }
    case 'jeugdproduct wijzigen': {
      const { aanbieder, code, ingangsdag } = wijziging;
      const nieuw = { aanbieder, categorie: JEUGDCATEGORIE, code };
      return wijzigProduct(stand, { domein: 'jeugd', aanbieder }, nieuw, ingangsdag, vandaag);
    }
    case 'laatste dag product':
      return laatsteDagVanProduct(stand, wijziging.van, wijziging.laatsteDag, vandaag);
    case 'geplande wijziging intrekken':
      return trekIn(stand, wijziging.van, wijziging.ingangsdag, vandaag);
  }
}

/** Aangeboden besluiten die op een antwoord wachten, geteld per product en ingangsdatum; geen zaken. */
export interface AangebodenAantal {
  readonly van: Productvan;
  /** Null van vóór migratie 0118: dan is niet bekend welk aanbod er gold. */
  readonly aanbod: Aanbod | null;
  readonly ingangsdatum: Kalenderdatum | null;
  readonly aantal: number;
}

/** Wat een wijziging nu met lopend werk doet; alleen aantallen. */
export interface Gevolgen {
  /** Zoveel aangeboden besluiten gelden nu nog en na de wijziging niet meer. */
  readonly vervallen: number;
  /** Zoveel aanvragen om deze voorzieningen van de Wmo hebben nog geen besluit; null als de wijziging niet over de Wmo gaat. */
  readonly zonderBesluit: number | null;
}

/** Geldt een aangeboden besluit nog? Dezelfde regels als bij het vaststellen (R-028 van wmo-aanvraag, R-043 van jeugd). */
function geldtNog(stand: Aanbodstand, aangeboden: AangebodenAantal, vandaag: Kalenderdatum): boolean {
  const { van, aanbod, ingangsdatum } = aangeboden;
  const hulp = voorHulpOp(periodenVan(stand, van), ingangsdatum ?? vandaag);
  if (hulp === undefined) return isOpHuidigAanbod(aanbod, null);
  const aanbieder = stand.aanbieders.find((a) => a.id === hulp.product.aanbieder);
  const laatsteDag = vroegsteLaatsteDag(hulp.product.laatsteDag, aanbieder?.laatsteDag ?? null);
  return (
    isOpHuidigAanbod(aanbod, hulp.product) &&
    !isGestopt(laatsteDag, ingangsdatum) &&
    !isNogNietIngegaan(hulp.eersteDag, ingangsdatum)
  );
}

/** Het aanbod zoals het na deze vastleggingen is. */
function pasToe(stand: Aanbodstand, vastleggingen: readonly Vastlegging[]): Aanbodstand {
  let volgnummer = Math.max(0, ...stand.producten.map((p) => p.volgnummer));
  const na = { ...stand };
  for (const v of vastleggingen) {
    if (v.wat === 'product') {
      volgnummer += 1;
      na.producten = [...na.producten, { ...v.product, volgnummer }];
    } else if (v.wat === 'aanbieder' && v.laatsteDag !== undefined) {
      const { id, laatsteDag } = v;
      na.aanbieders = na.aanbieders.map((a) => (a.id === id ? { ...a, laatsteDag } : a));
    }
  }
  return na;
}

/** De voorzieningen van de Wmo waar de wijziging over gaat: één, of alles wat een aanbieder vanaf vandaag levert. */
function geraakteVoorzieningen(
  stand: Aanbodstand,
  vastleggingen: readonly Vastlegging[],
  vandaag: Kalenderdatum,
): readonly Voorziening[] | null {
  const uit = new Set<string>();
  let wmo = false;
  for (const v of vastleggingen) {
    if (v.wat === 'product' && v.product.van.domein === 'wmo') {
      wmo = true;
      uit.add(v.product.van.voorziening);
    } else if (v.wat === 'aanbieder' && v.laatsteDag !== undefined) {
      wmo = true;
      for (const { id } of stand.voorzieningen) {
        const straks = periodenVan(stand, { domein: 'wmo', voorziening: id }).filter(
          (p) => p.totEnMet === null || p.totEnMet >= vandaag,
        );
        if (straks.some((p) => p.aanbieder === v.id)) uit.add(id);
      }
    }
  }
  return wmo ? stand.voorzieningen.filter((v) => uit.has(v.id)) : null;
}

export function gevolgenVan(
  stand: Aanbodstand,
  vastleggingen: readonly Vastlegging[],
  aangeboden: readonly AangebodenAantal[],
  vandaag: Kalenderdatum,
): Gevolgen {
  const na = pasToe(stand, vastleggingen);
  const geraakt = geraakteVoorzieningen(stand, vastleggingen, vandaag);
  return {
    vervallen: aangeboden
      .filter((a) => geldtNog(stand, a, vandaag) && !geldtNog(na, a, vandaag))
      .reduce((som, { aantal }) => som + aantal, 0),
    zonderBesluit: geraakt === null ? null : geraakt.reduce((som, { zonderBesluit }) => som + zonderBesluit, 0),
  };
}
