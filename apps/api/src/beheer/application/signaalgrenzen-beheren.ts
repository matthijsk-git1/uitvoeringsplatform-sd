import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type GeplandeGrens,
  geplandeGrenzen,
  grensOp,
  KADERS,
  laatsteNummer,
  type Signaalgrensrij,
  TERMIJNEN,
  type Termijn,
} from '../../signaalgrens/domain/signaalgrens.js';
import { type Beheerfout, LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import {
  type Grenswens,
  magGrensIngaan,
  magGrensIntrekken,
  magGrensKiezen,
  type Signaalgevolgen,
  signaalgevolgen,
} from '../domain/signaalgrens-wijzigen.js';
import { auditregel, eisBeheerder, type Uitkomst, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Signaalgrenswijziging } from './poorten.js';

// R-077 De beheerder kiest vanaf hoeveel dagen een termijn op `let op` staat, met een ingangsdag (ADR-0052, aanvulling 2026-12-29, deel 2). Alleen de rol
// `beheerder` met het doel `inrichting beheren`; zonder die rol 403 zonder auditregel. Een wijziging is een nieuwe rij: de trigger schrijft de
// geschiedenis en de auditregel, met de beheerder als actor.

const DOEL: Doel = 'inrichting beheren';
const WIJZIGEN = 'signaalgrens wijzigen';

export interface Signaalgrensstand {
  readonly termijn: Termijn;
  /** Vanaf hoeveel dagen de termijn vandaag op `let op` staat. */
  readonly nu: number;
  /** Wat er nog ingaat, de vroegste eerst. */
  readonly gepland: readonly GeplandeGrens[];
  /** Het nummer van de laatste vastlegging; een wijziging stuurt het mee, zodat niemand ongemerkt de keuze van een ander overschrijft. */
  readonly versie: number;
}

export interface Signaalgrens extends Signaalgrensstand {
  readonly laagste: number;
  readonly hoogste: number;
  /** De laatste eerst. */
  readonly wijzigingen: readonly Signaalgrenswijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

export interface Signaalgrenzen {
  /** Alleen van de domeinen die de gemeente gebruikt. */
  readonly signaalgrenzen: readonly Signaalgrens[];
}

/** Vaste velden van het antwoord (BE-I1): bij de gevolgen aantallen, geen zaken. */
export const SIGNAALGRENS_VELDEN = {
  grens: ['termijn', 'nu', 'gepland', 'versie', 'laagste', 'hoogste', 'wijzigingen', 'meer'],
  gepland: ['ingangsdag', 'dagen'],
  wijziging: ['tijdstip', 'door', 'soort', 'dagen', 'ingangsdag'],
  gevolgen: ['lopend', 'letOpNu', 'letOpStraks'],
} as const satisfies {
  readonly grens: readonly (keyof Signaalgrens)[];
  readonly gepland: readonly (keyof GeplandeGrens)[];
  readonly wijziging: readonly (keyof Signaalgrenswijziging)[];
  readonly gevolgen: readonly (keyof Signaalgevolgen)[];
};

const voorwerp = (termijn: Termijn): Voorwerp => ({ objecttype: 'signaalgrens', objectId: termijn, doel: DOEL });

const standUit = (termijn: Termijn, rijen: readonly Signaalgrensrij[], vandaag: Kalenderdatum): Signaalgrensstand => ({
  termijn,
  nu: grensOp(rijen, termijn, vandaag),
  gepland: geplandeGrenzen(rijen, termijn, vandaag),
  versie: laatsteNummer(rijen, termijn),
});

export class SignaalgrenzenBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Alle grenzen op één scherm. De geschiedenis zegt wat een collega deed; daarom per grens een eigen auditregel naast `raadplegen`. */
  async bekijken(beheerder: Beheerder): Promise<Signaalgrenzen> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const rijen = await opslag.signaalgrenzen();
      const signaalgrenzen: Signaalgrens[] = [];
      for (const termijn of TERMIJNEN) {
        const { domein, laagste, hoogste } = KADERS[termijn];
        if ((await opslag.ontvangendTeam(domein)) === null) continue;
        const wijzigingen = await opslag.signaalgrenswijzigingen(termijn, LAATSTE_WIJZIGINGEN + 1);
        await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(termijn)));
        await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', voorwerp(termijn)));
        signaalgrenzen.push({
          ...standUit(termijn, rijen, this.vandaag()),
          laagste,
          hoogste,
          wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
          meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
        });
      }
      return { signaalgrenzen };
    });
  }

  /** Hoeveel zaken er met deze grens op `let op` zouden staan, zonder haar vast te leggen. Wat niet kan, is hier al een weigering. */
  gevolgen(beheerder: Beheerder, termijn: Termijn, wens: Grenswens): Promise<Signaalgevolgen> {
    return this.voorTermijn(beheerder, WIJZIGEN, termijn, async (opslag) => {
      const vandaag = this.vandaag();
      const rijen = await opslag.signaalgrenzen();
      const fout = magGrensIngaan(rijen, termijn, wens, vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(termijn)));
      const grens = { nu: grensOp(rijen, termijn, vandaag), straks: wens.dagen };
      return { klaar: signaalgevolgen(termijn, await opslag.lopendeZaken(termijn), grens, vandaag) };
    });
  }

  /** `versie` is de laatste die de beheerder op het scherm zag. */
  kies(
    beheerder: Beheerder,
    termijn: Termijn,
    { versie, dagen, ingangsdag }: Grenswens & { readonly versie: number },
  ): Promise<Signaalgrensstand> {
    return this.schrijf(beheerder, WIJZIGEN, termijn, async (opslag, rijen, vandaag) => {
      const fout = magGrensKiezen(rijen, termijn, versie, { dagen, ingangsdag }, vandaag);
      if (fout === null) await opslag.voegSignaalgrensToe({ termijn, dagen, geldtVan: ingangsdag });
      return fout;
    });
  }

  /** Haalt weg wat er op deze dag zou ingaan; wat daarvoor gold, blijft gelden. */
  trekIn(
    beheerder: Beheerder,
    termijn: Termijn,
    { ingangsdag, versie }: { readonly ingangsdag: Kalenderdatum; readonly versie: number },
  ): Promise<Signaalgrensstand> {
    return this.schrijf(beheerder, 'geplande signaalgrens intrekken', termijn, async (opslag, rijen, vandaag) => {
      const fout = magGrensIntrekken(rijen, termijn, versie, ingangsdag, vandaag);
      if (fout === null) await opslag.voegSignaalgrensToe({ termijn, dagen: null, geldtVan: ingangsdag });
      return fout;
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  /** Van een domein dat uit staat, is er geen signaalgrens. */
  private voorTermijn<T>(
    beheerder: Beheerder,
    handeling: string,
    termijn: Termijn,
    werk: (opslag: Beheeropslag) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    return wijzigAlsBeheerder(this.transacties, beheerder, handeling, voorwerp(termijn), async (opslag) =>
      (await opslag.ontvangendTeam(KADERS[termijn].domein)) === null ? { weigering: 'niet gevonden' } : werk(opslag),
    );
  }

  /** Eerst de lock op deze grens, dan lezen en toetsen (LES-0015). */
  private schrijf(
    beheerder: Beheerder,
    handeling: string,
    termijn: Termijn,
    werk: (
      opslag: Beheeropslag,
      rijen: readonly Signaalgrensrij[],
      vandaag: Kalenderdatum,
    ) => Promise<Beheerfout | null>,
  ): Promise<Signaalgrensstand> {
    return this.voorTermijn(beheerder, handeling, termijn, async (opslag) => {
      await opslag.vergrendelSignaalgrens(termijn);
      const vandaag = this.vandaag();
      const fout = await werk(opslag, await opslag.signaalgrenzen(), vandaag);
      if (fout !== null) return { weigering: fout };
      return { klaar: standUit(termijn, await opslag.signaalgrenzen(), vandaag) };
    });
  }
}
