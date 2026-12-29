import type { Doel } from '../../autorisatie/domain/doel.js';
import {
  type Controle,
  type Controlerij,
  CONTROLES,
  type GeplandeControle,
  geplandeControles,
  laatsteNummer,
  staatAan,
} from '../../controle/domain/controle.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import {
  type Controlegevolgen,
  controlegevolgen,
  magControleAan,
  magControleAanzetten,
} from '../domain/controle-wijzigen.js';
import {
  hoeIntrekken,
  magDirectIntrekken,
  magIntrekken,
  magVoorstellen,
  toetsReden,
  type Voorstelgevolgen,
  voorstelgevolgen,
  type Voorstelwens,
  vraagtGoedkeuring,
} from '../domain/voorstel.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Controlewijziging, Voorstelrij } from './poorten.js';
import { type Controlebeeld, isControlebeeld, voorstelbeeld } from './voorstelbeeld.js';
import { vergrendeldVoorstel } from './voorstellen-goedkeuren.js';

// R-078 De beheerder ziet welke controles er aan staan en zet er een aan, met een ingangsdag (ADR-0052, aanvulling 2026-12-29, deel 3 en 4). Alleen de rol
// `beheerder` met het doel `inrichting beheren`; zonder die rol 403 zonder auditregel. Een wijziging is een nieuwe rij: de trigger schrijft de
// geschiedenis en de auditregel. Maakt een wijziging een controle losser, dan doet de beheerder een voorstel (R-079): er verandert pas iets als een
// ander het goedkeurt (`voorstellen-goedkeuren.ts`). De database weigert het anders ook.

const DOEL: Doel = 'inrichting beheren';
const AANZETTEN = 'controle aanzetten';
const VOORSTELLEN = 'voorstellen';

/** Een geplande stand, met hoe ze weg kan: `direct`, met een `voorstel`, of null als dat niets verandert (R-079). */
export interface Geplandestand extends GeplandeControle {
  readonly intrekken: 'direct' | 'voorstel' | null;
}

export interface Controlestand {
  readonly controle: Controle;
  /** Of de controle vandaag aan staat. */
  readonly aan: boolean;
  /** Wat er nog ingaat, de vroegste eerst. */
  readonly gepland: readonly Geplandestand[];
  /** Het nummer van de laatste vastlegging; een wijziging stuurt het mee, zodat niemand ongemerkt de keuze van een ander overschrijft. */
  readonly versie: number;
  /** Het laatste voorstel over deze controle en wat ermee gebeurde, of null (R-079). */
  readonly voorstel: Controlebeeld | null;
}

export interface Controleoverzicht extends Controlestand {
  /** De laatste eerst. */
  readonly wijzigingen: readonly Controlewijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

export interface Controles {
  readonly controles: readonly Controleoverzicht[];
}

/** Vaste velden van het antwoord (BE-I1): bij de gevolgen een aantal, geen zaken. */
export const CONTROLE_VELDEN = {
  controle: ['controle', 'aan', 'gepland', 'versie', 'voorstel', 'wijzigingen', 'meer'],
  gepland: ['ingangsdag', 'aan', 'intrekken'],
  wijziging: ['tijdstip', 'door', 'soort', 'aan', 'ingangsdag', 'voorstel'],
  gevolgen: ['vervalt'],
} as const satisfies {
  readonly controle: readonly (keyof Controleoverzicht)[];
  readonly gepland: readonly (keyof Geplandestand)[];
  readonly wijziging: readonly (keyof Controlewijziging)[];
  readonly gevolgen: readonly (keyof Controlegevolgen)[];
};

const voorwerp = (controle: Controle): Voorwerp => ({ objecttype: 'controle', objectId: controle, doel: DOEL });

const alsStand = (
  controle: Controle,
  rijen: readonly Controlerij[],
  laatste: Voorstelrij | null,
  vandaag: Kalenderdatum,
): Controlestand => {
  const voorstel = laatste && voorstelbeeld(laatste, { controles: rijen, parameters: [] }, vandaag);
  return {
    controle,
    aan: staatAan(rijen, controle, vandaag),
    gepland: geplandeControles(rijen, controle, vandaag).map((g) => ({
      ...g,
      intrekken: hoeIntrekken(rijen, controle, g.ingangsdag, vandaag),
    })),
    versie: laatsteNummer(rijen, controle),
    voorstel: voorstel !== null && isControlebeeld(voorstel) ? voorstel : null,
  };
};

const standUit = async (opslag: Beheeropslag, controle: Controle, vandaag: Kalenderdatum): Promise<Controlestand> =>
  alsStand(controle, await opslag.controles(), await opslag.laatsteVoorstel(controle), vandaag);

export class ControlesBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Alle controles op één scherm. De geschiedenis zegt wat een collega deed; daarom per controle een eigen auditregel naast `raadplegen`. */
  async bekijken(beheerder: Beheerder): Promise<Controles> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const rijen = await opslag.controles();
      const controles: Controleoverzicht[] = [];
      for (const controle of CONTROLES) {
        const wijzigingen = await opslag.controlewijzigingen(controle, LAATSTE_WIJZIGINGEN + 1);
        await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(controle)));
        await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', voorwerp(controle)));
        controles.push({
          ...alsStand(controle, rijen, await opslag.laatsteVoorstel(controle), this.vandaag()),
          wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
          meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
        });
      }
      return { controles };
    });
  }

  /** Hoeveel aangeboden besluiten er vervallen als deze controle aangaat, zonder haar aan te zetten. Wat niet kan, is hier al een weigering. */
  gevolgen(beheerder: Beheerder, controle: Controle, ingangsdag: Kalenderdatum): Promise<Controlegevolgen> {
    return wijzigAlsBeheerder(this.transacties, beheerder, AANZETTEN, voorwerp(controle), async (opslag) => {
      const fout = magControleAan(await opslag.controles(), controle, ingangsdag, this.vandaag());
      if (fout !== null) return { weigering: fout };
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(controle)));
      return { klaar: controlegevolgen(controle, await opslag.aangebodenPerToets()) };
    });
  }

  /** `versie` is de laatste die de beheerder op het scherm zag. Eerst de lock op deze controle, dan lezen en toetsen (LES-0015). */
  zetAan(
    beheerder: Beheerder,
    controle: Controle,
    { ingangsdag, versie }: { readonly ingangsdag: Kalenderdatum; readonly versie: number },
  ): Promise<Controlestand> {
    return wijzigAlsBeheerder(this.transacties, beheerder, AANZETTEN, voorwerp(controle), async (opslag) => {
      await opslag.vergrendelControle(controle);
      const vandaag = this.vandaag();
      const fout = magControleAanzetten(await opslag.controles(), controle, versie, ingangsdag, vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.zetControleAan(controle, ingangsdag);
      return { klaar: await standUit(opslag, controle, vandaag) };
    });
  }

  /** Haalt een geplande "uit" weg: dan blijft de controle aan, en daar is geen goedkeuring voor nodig. Ook als een ander die "uit" goedkeurde. */
  trekIn(
    beheerder: Beheerder,
    controle: Controle,
    { ingangsdag, versie }: { readonly ingangsdag: Kalenderdatum; readonly versie: number },
  ): Promise<Controlestand> {
    return wijzigAlsBeheerder(this.transacties, beheerder, 'controle intrekken', voorwerp(controle), async (opslag) => {
      await opslag.vergrendelControle(controle);
      const vandaag = this.vandaag();
      const fout = magDirectIntrekken(await opslag.controles(), controle, versie, ingangsdag, vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.trekControleIn(controle, ingangsdag);
      return { klaar: await standUit(opslag, controle, vandaag) };
    });
  }

  /** Wat er gebeurt als een ander dit voorstel goedkeurt, zonder het te doen. Wat niet kan, is hier al een weigering. */
  voorstelgevolgen(beheerder: Beheerder, wens: Voorstelwens): Promise<Voorstelgevolgen> {
    return wijzigAlsBeheerder(this.transacties, beheerder, VOORSTELLEN, voorwerp(wens.controle), async (opslag) => {
      const rijen = await opslag.controles();
      const fout = vraagtGoedkeuring(rijen, wens, this.vandaag());
      if (fout !== null) return { weigering: fout };
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(wens.controle)));
      return { klaar: voorstelgevolgen(rijen, wens, await opslag.aangebodenPerToets()) };
    });
  }

  /** Er verandert nog niets aan de controle. */
  stelVoor(
    beheerder: Beheerder,
    { versie, waarom, ...wens }: Voorstelwens & { readonly versie: number; readonly waarom: string },
  ): Promise<Controlestand> {
    const { controle } = wens;
    return wijzigAlsBeheerder(this.transacties, beheerder, VOORSTELLEN, voorwerp(controle), async (opslag) => {
      await opslag.vergrendelControle(controle);
      const vandaag = this.vandaag();
      const laatste = (await opslag.laatsteVoorstel(controle))?.voorstel ?? null;
      const fout = magVoorstellen(await opslag.controles(), laatste, wens, waarom, versie, vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.doeVoorstel({ ...wens, versie, waarom: toetsReden(waarom) ?? waarom });
      return { klaar: await standUit(opslag, controle, vandaag) };
    });
  }

  /** Een open voorstel, ook dat van een collega. */
  trekVoorstelIn(beheerder: Beheerder, nummer: number): Promise<Controlestand> {
    const object: Voorwerp = { objecttype: 'voorstel', objectId: String(nummer), doel: DOEL };
    return wijzigAlsBeheerder(this.transacties, beheerder, 'voorstel intrekken', object, async (opslag) => {
      const gevonden = await vergrendeldVoorstel(opslag, nummer);
      // Een voorstel over het beleid trekt de beheerder in bij het beleid (`beleid-beheren.ts`).
      if (gevonden === null || gevonden.voorstel.soort === 'beleid') return { weigering: 'niet gevonden' };
      const vandaag = this.vandaag();
      const { controle } = gevonden.voorstel;
      const fout = magIntrekken(gevonden.voorstel, laatsteNummer(await opslag.controles(), controle), vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.trekVoorstelIn(nummer);
      return { klaar: await standUit(opslag, controle, vandaag) };
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}
