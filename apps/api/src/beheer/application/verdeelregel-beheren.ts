import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  geplandeVersies,
  hoogsteVersie,
  type Regelversie,
  soortOp,
  type Verdeelsoort,
} from '../../wmo-melding/domain/verdeelregel.js';
import { type Beheerfout, LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import {
  magKeuzeIngaan,
  magKeuzeIntrekken,
  magKiezen,
  type Verdeelgevolgen,
  verdeelgevolgen,
  type Verdeelkeuze,
} from '../domain/verdeelregel-wijzigen.js';
import { auditregel, type Uitkomst, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, TeamRij, Verdeelregelwijziging } from './poorten.js';

// R-076 De beheerder kiest hoe een team van de Wmo nieuwe meldingen verdeelt, met een ingangsdag (ADR-0052, aanvulling 2026-12-29). Alleen de rol
// `beheerder` met het doel `inrichting beheren`; zonder die rol 403 zonder auditregel. Een wijziging is een nieuwe versie: de trigger schrijft de
// geschiedenis en de auditregel, met de beheerder als actor. Wat er al een consulent heeft, blijft zoals het is.

const DOEL: Doel = 'inrichting beheren';
const WIJZIGEN = 'verdeelregel wijzigen';

/** Een keuze die nog moet ingaan. */
export interface GeplandeVerdeling {
  readonly ingangsdag: Kalenderdatum;
  readonly soort: Verdeelsoort;
}

export interface Verdeelstand {
  readonly team: { readonly id: string; readonly naam: string };
  /** Hoe het team vandaag verdeelt. */
  readonly nu: Verdeelsoort;
  /** Wat er nog ingaat, de vroegste eerst. */
  readonly gepland: readonly GeplandeVerdeling[];
  /** De laatst vastgelegde versie; een wijziging stuurt haar mee, zodat niemand ongemerkt de keuze van een ander overschrijft. */
  readonly versie: number;
}

export interface Verdeeloverzicht extends Verdeelstand {
  /** De laatste eerst. */
  readonly wijzigingen: readonly Verdeelregelwijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

export interface Verdeelwens {
  readonly soort: Verdeelkeuze;
  readonly ingangsdag: Kalenderdatum;
}

/** Vaste velden van het antwoord (BE-I1): aantallen, geen meldingen, en van wie er afwezig is geen naam. */
export const VERDEELREGEL_VELDEN = {
  overzicht: ['team', 'nu', 'gepland', 'versie', 'wijzigingen', 'meer'],
  gepland: ['ingangsdag', 'soort'],
  wijziging: ['tijdstip', 'door', 'soort', 'verdeling', 'ingangsdag'],
  gevolgen: ['consulenten', 'meldingen'],
} as const satisfies {
  readonly overzicht: readonly (keyof Verdeeloverzicht)[];
  readonly gepland: readonly (keyof GeplandeVerdeling)[];
  readonly wijziging: readonly (keyof Verdeelregelwijziging)[];
  readonly gevolgen: readonly (keyof Verdeelgevolgen)[];
};

const voorwerp = (team: string): Voorwerp => ({ objecttype: 'verdeelregel', objectId: team, doel: DOEL });

const standUit = (team: TeamRij, versies: readonly Regelversie[], vandaag: Kalenderdatum): Verdeelstand => ({
  team: { id: team.id, naam: team.naam },
  nu: soortOp(versies, vandaag),
  gepland: geplandeVersies(versies, vandaag).map(({ geldtVan, soort }) => ({ ingangsdag: geldtVan, soort })),
  versie: hoogsteVersie(versies),
});

export class VerdeelregelBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De geschiedenis zegt wat een collega deed; daarom een eigen auditregel naast `raadplegen`, zoals bij een team. */
  bekijken(beheerder: Beheerder, id: string): Promise<Verdeeloverzicht> {
    return this.voorTeam(beheerder, 'raadplegen', id, async (opslag, team) => {
      const stand = standUit(team, await opslag.verdeelregelversies(id), this.vandaag());
      const wijzigingen = await opslag.verdeelregelwijzigingen(id, LAATSTE_WIJZIGINGEN + 1);
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(id)));
      await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', voorwerp(id)));
      return {
        klaar: {
          ...stand,
          wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
          meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
        },
      };
    });
  }

  /** Wat deze keuze zou doen met wat er nu ligt, zonder haar vast te leggen. Wat niet kan, is hier al een weigering. */
  gevolgen(beheerder: Beheerder, id: string, { soort, ingangsdag }: Verdeelwens): Promise<Verdeelgevolgen> {
    return this.voorTeam(beheerder, WIJZIGEN, id, async (opslag) => {
      const fout = magKeuzeIngaan(await opslag.verdeelregelversies(id), soort, ingangsdag, this.vandaag());
      if (fout !== null) return { weigering: fout };
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(id)));
      return {
        klaar: verdeelgevolgen(soort, await opslag.verdeelbezetting(id, ingangsdag), await opslag.onverdeeld(id)),
      };
    });
  }

  /** `versie` is de laatste die de beheerder op het scherm zag. */
  kies(
    beheerder: Beheerder,
    id: string,
    { soort, ingangsdag, versie }: Verdeelwens & { readonly versie: number },
  ): Promise<Verdeelstand> {
    return this.schrijf(beheerder, WIJZIGEN, id, async (opslag, versies, vandaag) => {
      const fout = magKiezen(versies, versie, soort, ingangsdag, vandaag);
      if (fout === null) await opslag.voegVerdeelregelToe(id, { soort, geldtVan: ingangsdag, ingetrokken: false });
      return fout;
    });
  }

  /** Haalt weg wat er op deze dag zou ingaan; wat daarvoor gold, blijft gelden. */
  trekIn(
    beheerder: Beheerder,
    id: string,
    { ingangsdag, versie }: { readonly ingangsdag: Kalenderdatum; readonly versie: number },
  ): Promise<Verdeelstand> {
    return this.schrijf(beheerder, 'geplande verdeelregel intrekken', id, async (opslag, versies, vandaag) => {
      const fout = magKeuzeIntrekken(versies, versie, ingangsdag, vandaag);
      if (fout === null)
        await opslag.voegVerdeelregelToe(id, { soort: 'geen', geldtVan: ingangsdag, ingetrokken: true });
      return fout;
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  /** Alleen een team van de Wmo verdeelt zelf (R-009); een ander team is hier onbekend. */
  private voorTeam<T>(
    beheerder: Beheerder,
    handeling: string,
    id: string,
    werk: (opslag: Beheeropslag, team: TeamRij) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    return wijzigAlsBeheerder(this.transacties, beheerder, handeling, voorwerp(id), async (opslag) => {
      const team = await opslag.team(id);
      return team?.domein === 'wmo' ? werk(opslag, team) : { weigering: 'niet gevonden' };
    });
  }

  /** Eerst dezelfde lock op het team als het verdelen, dan lezen en toetsen (LES-0015). */
  private schrijf(
    beheerder: Beheerder,
    handeling: string,
    id: string,
    werk: (opslag: Beheeropslag, versies: readonly Regelversie[], vandaag: Kalenderdatum) => Promise<Beheerfout | null>,
  ): Promise<Verdeelstand> {
    return this.voorTeam(beheerder, handeling, id, async (opslag, team) => {
      await opslag.vergrendelTeam(id);
      const vandaag = this.vandaag();
      const fout = await werk(opslag, await opslag.verdeelregelversies(id), vandaag);
      if (fout !== null) return { weigering: fout };
      return { klaar: standUit(team, await opslag.verdeelregelversies(id), vandaag) };
    });
  }
}
