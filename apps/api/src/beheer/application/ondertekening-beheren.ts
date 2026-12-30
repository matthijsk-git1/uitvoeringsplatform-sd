import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  geldendOp,
  geplandNa,
  isZelfdeOndertekening,
  type Ondertekening,
  type Ondertekeningsrij,
} from '../../ondertekening/domain/ondertekening.js';
import { LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import {
  type IngevuldeOndertekening,
  magIngaan,
  magIntrekken,
  toetsOndertekening,
} from '../domain/ondertekening-wijzigen.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Ondertekeningswijziging } from './poorten.js';

// R-074 De beheerder beheert wie een besluit ondertekent, per domein en met een ingangsdag (ADR-0052). Alleen de rol `beheerder` met het doel
// `inrichting beheren`; zonder die rol 403 zonder auditregel. Een wijziging is een nieuwe rij: de trigger schrijft de geschiedenis en de
// auditregel, met de beheerder als actor. Een aangeboden besluit met de vorige ondertekening vervalt vanzelf op de ingangsdag (R-028 en R-030 van
// wmo-aanvraag, R-043 van jeugd, R-068 van inkomen); hier staat alleen hoeveel het er zijn.

const DOEL: Doel = 'inrichting beheren';

/** Een ondertekening die nog moet ingaan. */
export interface GeplandeOndertekening extends Ondertekening {
  readonly ingangsdag: Kalenderdatum;
}

export interface Ondertekeningstand {
  readonly domein: Domein;
  /** Wat er vandaag geldt; null wat de gemeente niet instelde. */
  readonly nu: Ondertekening;
  /** Wat er nog ingaat, de vroegste eerst. */
  readonly gepland: readonly GeplandeOndertekening[];
}

export interface Ondertekeningsoverzicht extends Ondertekeningstand {
  /** Hoeveel besluiten met de ondertekening van vandaag zijn aangeboden en op een antwoord wachten: die vervallen bij een wijziging. */
  readonly aangeboden: number;
  /** De laatste eerst. */
  readonly wijzigingen: readonly Ondertekeningswijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

/** Vaste velden van het antwoord (BE-I1): van de aangeboden besluiten alleen het aantal. */
export const ONDERTEKENING_VELDEN = {
  overzicht: ['domein', 'nu', 'gepland', 'aangeboden', 'wijzigingen', 'meer'],
  nu: ['functie', 'mandaatbesluit'],
  gepland: ['ingangsdag', 'functie', 'mandaatbesluit'],
  wijziging: ['tijdstip', 'door', 'soort', 'ingangsdag', 'functie', 'mandaatbesluit'],
} as const satisfies {
  readonly overzicht: readonly (keyof Ondertekeningsoverzicht)[];
  readonly nu: readonly (keyof Ondertekening)[];
  readonly gepland: readonly (keyof GeplandeOndertekening)[];
  readonly wijziging: readonly (keyof Ondertekeningswijziging)[];
};

const voorwerp = (domein: Domein): Voorwerp => ({ objecttype: 'ondertekening', objectId: domein, doel: DOEL });

const standUit = (domein: Domein, rijen: readonly Ondertekeningsrij[], vandaag: Kalenderdatum): Ondertekeningstand => ({
  domein,
  nu: geldendOp(rijen, vandaag),
  gepland: geplandNa(rijen, vandaag).map(({ geldtVan, functie, mandaatbesluit }) => ({
    ingangsdag: geldtVan,
    functie,
    mandaatbesluit,
  })),
});

export class OndertekeningBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De geschiedenis zegt wat een collega deed; daarom een eigen auditregel naast `raadplegen`, zoals bij een team. */
  async bekijken(beheerder: Beheerder, domein: Domein): Promise<Ondertekeningsoverzicht> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const stand = standUit(domein, await opslag.ondertekeningen(domein), this.vandaag());
      const aangeboden = await opslag.aangebodenOndertekeningen(domein);
      const wijzigingen = await opslag.ondertekeningswijzigingen(domein, LAATSTE_WIJZIGINGEN + 1);
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(domein)));
      await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', voorwerp(domein)));
      return {
        ...stand,
        aangeboden: aangeboden
          .filter((a) => isZelfdeOndertekening(a, stand.nu))
          .reduce((som, { aantal }) => som + aantal, 0),
        wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
        meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
      };
    });
  }

  async wijzig(
    beheerder: Beheerder,
    domein: Domein,
    invoer: IngevuldeOndertekening & { readonly ingangsdag: Kalenderdatum },
  ): Promise<Ondertekeningstand> {
    return this.schrijf(beheerder, 'ondertekening wijzigen', domein, async (opslag, rijen, vandaag) => {
      const toets = toetsOndertekening(invoer);
      if (!toets.geldig) return toets.fout;
      const fout = magIngaan(rijen, toets.ondertekening, invoer.ingangsdag, vandaag);
      if (fout !== null) return fout;
      await opslag.voegOndertekeningToe(domein, { ...toets.ondertekening, geldtVan: invoer.ingangsdag });
      return null;
    });
  }

  /** Haalt weg wat er op deze dag zou ingaan; wat daarvoor gold, blijft gelden. */
  async trekIn(beheerder: Beheerder, domein: Domein, ingangsdag: Kalenderdatum): Promise<Ondertekeningstand> {
    return this.schrijf(beheerder, 'geplande ondertekening intrekken', domein, async (opslag, rijen, vandaag) => {
      const fout = magIntrekken(rijen, ingangsdag, vandaag);
      if (fout === null) await opslag.trekOndertekeningIn(domein, ingangsdag);
      return fout;
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  /** Eerst de lock op de ondertekening van dit domein, dan lezen en toetsen (LES-0015). */
  private schrijf(
    beheerder: Beheerder,
    handeling: string,
    domein: Domein,
    werk: (
      opslag: Beheeropslag,
      rijen: readonly Ondertekeningsrij[],
      vandaag: Kalenderdatum,
    ) => Promise<ReturnType<typeof magIngaan>>,
  ): Promise<Ondertekeningstand> {
    return wijzigAlsBeheerder(this.transacties, beheerder, handeling, voorwerp(domein), async (opslag) => {
      await opslag.vergrendelOndertekening(domein);
      const vandaag = this.vandaag();
      const fout = await werk(opslag, await opslag.ondertekeningen(domein), vandaag);
      if (fout !== null) return { weigering: fout };
      return { klaar: standUit(domein, await opslag.ondertekeningen(domein), vandaag) };
    });
  }
}
