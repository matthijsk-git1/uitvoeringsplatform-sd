import type { Doel } from '../../autorisatie/domain/doel.js';
import { type Aanbod, geldendOp, geplandNa, type Productperiode } from '../../berichtenverkeer/domain/aanbod.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Productcategorie, WMO_PRODUCTCATEGORIEEN } from '../../wmo-aanvraag/domain/productcategorie.js';
import {
  type Aanbieder,
  type Aanbodstand,
  type Aanbodwijziging,
  type Gevolgen,
  gevolgenVan,
  idVan,
  periodenVan,
  type Productvan,
  toetsWijziging,
} from '../domain/aanbod-wijzigen.js';
import { LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Aanbodwijzigingsrij, Beheerder, Beheertransacties } from './poorten.js';

// R-075 De beheerder beheert welke aanbieder welke hulp levert, met een ingangsdag (ADR-0052, tweede aanvulling 2026-12-28). Alleen de rol `beheerder`
// met het doel `inrichting beheren`; zonder die rol 403 zonder auditregel. De triggers schrijven de geschiedenis en de auditregel van een wijziging, met
// de beheerder als actor. Een aangeboden besluit dat door een wijziging niet meer klopt, vervalt vanzelf (R-028 van wmo-aanvraag, R-043 van jeugd);
// vooraf ziet de beheerder alleen hoeveel het er zijn.

const DOEL: Doel = 'inrichting beheren';

export interface Product extends Aanbod {
  readonly laatsteDag: Kalenderdatum | null;
}

/** Een product dat nog moet ingaan. */
export interface GeplandProduct extends Product {
  readonly ingangsdag: Kalenderdatum;
}

export interface Productstand {
  /** Wat er geldt voor hulp die vandaag ingaat; null als er nog niets geldt. */
  readonly nu: Product | null;
  /** Wat er nog ingaat, de vroegste eerst. */
  readonly gepland: readonly GeplandProduct[];
}

export interface Voorzieningstand extends Productstand {
  readonly id: string;
  readonly naam: string;
  /** Of iemand haar al aanvroeg: dan staat de naam vast. */
  readonly aangevraagd: boolean;
}

export interface Jeugdproductstand extends Productstand {
  readonly aanbieder: string;
}

export interface Aanbodoverzicht {
  readonly aanbieders: readonly Aanbieder[];
  /** De voorzieningen van de Wmo. */
  readonly voorzieningen: readonly Voorzieningstand[];
  /** Wie er ambulante jeugdhulp levert; null als de gemeente het platform niet voor Jeugd gebruikt. */
  readonly jeugdproducten: readonly Jeugdproductstand[] | null;
  /** Waar de beheerder voor de Wmo uit kiest. */
  readonly categorieen: readonly Productcategorie[];
  /** De laatste eerst. */
  readonly wijzigingen: readonly Aanbodwijzigingsrij[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

/** Waar een wijziging over ging: bij toevoegen het nieuwe ID. */
export interface Gewijzigd {
  readonly id: string;
}

/** Vaste velden van het antwoord (BE-I1): geen zaken, en geen aantallen aanvragen. */
export const AANBOD_VELDEN = {
  overzicht: ['aanbieders', 'voorzieningen', 'jeugdproducten', 'categorieen', 'wijzigingen', 'meer'],
  aanbieder: ['id', 'naam', 'agbCode', 'laatsteDag'],
  voorziening: ['id', 'naam', 'aangevraagd', 'nu', 'gepland'],
  jeugdproduct: ['aanbieder', 'nu', 'gepland'],
  gevolgen: ['vervallen', 'zonderBesluit'],
} as const satisfies {
  readonly overzicht: readonly (keyof Aanbodoverzicht)[];
  readonly aanbieder: readonly (keyof Aanbieder)[];
  readonly voorziening: readonly (keyof Voorzieningstand)[];
  readonly jeugdproduct: readonly (keyof Jeugdproductstand)[];
  readonly gevolgen: readonly (keyof Gevolgen)[];
};

const HET_AANBOD: Voorwerp = { objecttype: 'aanbod', objectId: 'aanbod', doel: DOEL };

/** Over welk deel van het aanbod een poging gaat; wat er nog niet is, heeft geen ID. */
function voorwerpVan(wijziging: Aanbodwijziging): Voorwerp {
  switch (wijziging.soort) {
    case 'aanbieder toevoegen':
    case 'voorziening toevoegen':
      return HET_AANBOD;
    case 'aanbieder hernoemen':
    case 'laatste dag aanbieder':
    case 'jeugdproduct wijzigen':
      return { ...HET_AANBOD, objectId: wijziging.aanbieder };
    case 'voorziening hernoemen':
    case 'product wijzigen':
      return { ...HET_AANBOD, objectId: wijziging.voorziening };
    case 'laatste dag product':
    case 'geplande wijziging intrekken':
      return { ...HET_AANBOD, objectId: idVan(wijziging.van) };
  }
}

const productUit = ({ aanbieder, categorie, code, laatsteDag }: Productperiode): Product => ({
  aanbieder,
  categorie,
  code,
  laatsteDag,
});

function productstand(stand: Aanbodstand, van: Productvan, vandaag: Kalenderdatum): Productstand {
  const perioden = periodenVan(stand, van);
  const nu = geldendOp(perioden, vandaag);
  return {
    nu: nu === undefined ? null : productUit(nu),
    gepland: geplandNa(perioden, vandaag).flatMap((p) =>
      p.van === null ? [] : [{ ingangsdag: p.van, ...productUit(p) }],
    ),
  };
}

const opNaam = <T extends { readonly naam: string }>(rijen: readonly T[]): T[] =>
  [...rijen].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));

function jeugdproducten(stand: Aanbodstand, vandaag: Kalenderdatum): Jeugdproductstand[] {
  const leveren = new Set(stand.producten.flatMap(({ van }) => (van.domein === 'jeugd' ? [van.aanbieder] : [])));
  return opNaam(stand.aanbieders)
    .filter((a) => leveren.has(a.id))
    .map(({ id }) => ({ aanbieder: id, ...productstand(stand, { domein: 'jeugd', aanbieder: id }, vandaag) }));
}

export class AanbodBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID in kleine letters. */
    private readonly nieuwId: () => string,
  ) {}

  /** De geschiedenis zegt wat een collega deed; daarom een eigen auditregel naast `raadplegen`, zoals bij de ondertekening. */
  async bekijken(beheerder: Beheerder): Promise<Aanbodoverzicht> {
    eisBeheerder(beheerder, DOEL);
    const vandaag = this.vandaag();
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const stand = await opslag.aanbod();
      const wijzigingen = await opslag.aanbodwijzigingen(LAATSTE_WIJZIGINGEN + 1);
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', HET_AANBOD));
      await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', HET_AANBOD));
      return {
        aanbieders: opNaam(stand.aanbieders),
        voorzieningen: opNaam(stand.voorzieningen).map(({ id, naam, aanvragen }) => ({
          id,
          naam,
          aangevraagd: aanvragen > 0,
          ...productstand(stand, { domein: 'wmo', voorziening: id }, vandaag),
        })),
        jeugdproducten: stand.jeugd ? jeugdproducten(stand, vandaag) : null,
        categorieen: WMO_PRODUCTCATEGORIEEN,
        wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
        meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
      };
    });
  }

  /** Wat deze wijziging nu zou doen, zonder haar vast te leggen. Wat niet kan, is hier al een weigering. */
  gevolgen(beheerder: Beheerder, wijziging: Aanbodwijziging): Promise<Gevolgen> {
    const voorwerp = voorwerpVan(wijziging);
    return wijzigAlsBeheerder(this.transacties, beheerder, wijziging.soort, voorwerp, async (opslag) => {
      const stand = await opslag.aanbod();
      const vandaag = this.vandaag();
      const toets = toetsWijziging(stand, wijziging, { vandaag, nieuwId: this.nieuwId() });
      if ('weigering' in toets) return toets;
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp));
      return { klaar: gevolgenVan(stand, toets.vastleggingen, await opslag.aangebodenProducten(), vandaag) };
    });
  }

  /** Eerst de lock op het aanbod, dan lezen en toetsen (LES-0015). */
  wijzig(beheerder: Beheerder, wijziging: Aanbodwijziging): Promise<Gewijzigd> {
    return wijzigAlsBeheerder(this.transacties, beheerder, wijziging.soort, voorwerpVan(wijziging), async (opslag) => {
      await opslag.vergrendelAanbod();
      const toets = toetsWijziging(await opslag.aanbod(), wijziging, {
        vandaag: this.vandaag(),
        nieuwId: this.nieuwId(),
      });
      if ('weigering' in toets) return toets;
      await opslag.legAanbodVast(toets.vastleggingen);
      return { klaar: { id: toets.over } };
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}
