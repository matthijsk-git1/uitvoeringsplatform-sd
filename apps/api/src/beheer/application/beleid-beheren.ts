import type { Doel } from '../../autorisatie/domain/doel.js';
import {
  beleidsfout,
  type Beleidsgevolgen,
  beleidsgevolgen,
  type Beleidsperiode,
  beleidsperioden,
  type Beleidswens,
  laatsteBeleidsnummer,
} from '../../inkomen/domain/beleid.js';
import { parameterVoor } from '../../inkomen/domain/parameters.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import { magBeleidVoorstellen, magIntrekken, toetsReden } from '../domain/voorstel.js';
import { auditregel, eisBeheerder, type Uitkomst, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Beleidswijziging } from './poorten.js';
import { type Beleidsbeeld, voorstelbeeld } from './voorstelbeeld.js';
import { vergrendeldVoorstel } from './voorstellen-goedkeuren.js';

// R-080 De beheerder ziet het beleid voor bijzondere bijstand en stelt nieuw beleid voor (ADR-0052, aanvulling 2026-12-29, deel 5). Alleen de rol
// `beheerder` met het doel `inrichting beheren`; zonder die rol 403 zonder auditregel. Er verandert pas iets als een ander het goedkeurt
// (`voorstellen-goedkeuren.ts`): de database weigert het anders ook. Een gemeente zonder Inkomen heeft geen beleid.

const DOEL: Doel = 'inrichting beheren';
const VOORSTELLEN = 'voorstellen';
const BELEID: Voorwerp = { objecttype: 'parameter', objectId: 'beleid', doel: DOEL };

export interface Beleidstand {
  /** Per periode wat er geldt, vanaf deze maand; leeg als er geen beleid is. */
  readonly perioden: readonly Beleidsperiode[];
  /** Het landelijke drempelbedrag van deze maand in centen, of null: een eigen bedrag ligt er niet boven (R-066 van inkomen). */
  readonly landelijkDrempelbedrag: number | null;
  /** Het nummer van de laatste vastlegging; een voorstel stuurt het mee, zodat niemand ongemerkt de keuze van een ander overschrijft. */
  readonly versie: number;
  /** Het laatste voorstel over het beleid en wat ermee gebeurde, of null. */
  readonly voorstel: Beleidsbeeld | null;
}

export interface Beleidsoverzicht extends Beleidstand {
  /** De laatste eerst. */
  readonly wijzigingen: readonly Beleidswijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

/** Vaste velden van het antwoord (BE-I1). */
export const BELEID_VELDEN = {
  overzicht: ['perioden', 'landelijkDrempelbedrag', 'versie', 'voorstel', 'wijzigingen', 'meer'],
  periode: ['vanaf', 'totEnMet', 'beleid'],
  wijziging: ['tijdstip', 'door', 'ingangsdag', 'laatsteDag', 'bron', 'voorstel'],
  gevolgen: ['nu', 'daarna'],
} as const satisfies {
  readonly overzicht: readonly (keyof Beleidsoverzicht)[];
  readonly periode: readonly (keyof Beleidsperiode)[];
  readonly wijziging: readonly (keyof Beleidswijziging)[];
  readonly gevolgen: readonly (keyof Beleidsgevolgen)[];
};

async function standUit(opslag: Beheeropslag, vandaag: Kalenderdatum): Promise<Beleidstand> {
  const parameters = await opslag.parameters();
  const laatste = await opslag.laatsteVoorstel('beleid');
  const voorstel = laatste && voorstelbeeld(laatste, { controles: [], parameters }, vandaag);
  return {
    perioden: beleidsperioden(parameters, vandaag),
    landelijkDrempelbedrag: parameterVoor(parameters, 'drempelbedrag', vandaag)?.waarde ?? null,
    versie: laatsteBeleidsnummer(parameters),
    voorstel: voorstel?.soort === 'beleid' ? voorstel : null,
  };
}

const zonderInkomen = async (opslag: Beheeropslag): Promise<boolean> =>
  (await opslag.ontvangendTeam('inkomen')) === null;

export class BeleidBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De geschiedenis zegt wat een collega deed; daarom een eigen auditregel naast `raadplegen`. Null zonder Inkomen. */
  async bekijken(beheerder: Beheerder): Promise<{ readonly beleid: Beleidsoverzicht | null }> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', BELEID));
      if (await zonderInkomen(opslag)) return { beleid: null };
      const wijzigingen = await opslag.beleidswijzigingen(LAATSTE_WIJZIGINGEN + 1);
      await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', BELEID));
      return {
        beleid: {
          ...(await standUit(opslag, this.vandaag())),
          wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
          meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
        },
      };
    });
  }

  /** Oud naast nieuw, zonder iets voor te stellen. Wat niet kan, is hier al een weigering. */
  gevolgen(beheerder: Beheerder, wens: Beleidswens): Promise<Beleidsgevolgen> {
    return this.stelVoorMet(beheerder, async (opslag) => {
      const rijen = await opslag.parameters();
      const fout = beleidsfout(rijen, wens, this.vandaag());
      if (fout !== null) return { weigering: fout };
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', BELEID));
      return { klaar: beleidsgevolgen(rijen, wens) };
    });
  }

  /** `versie` is de laatste die de beheerder op het scherm zag. Er verandert nog niets aan het beleid. */
  stelVoor(
    beheerder: Beheerder,
    { versie, waarom, beleid }: { readonly beleid: Beleidswens; readonly versie: number; readonly waarom: string },
  ): Promise<Beleidstand> {
    return this.stelVoorMet(beheerder, async (opslag) => {
      await opslag.vergrendelBeleid();
      const vandaag = this.vandaag();
      const laatste = (await opslag.laatsteVoorstel('beleid'))?.voorstel ?? null;
      const fout = magBeleidVoorstellen(await opslag.parameters(), laatste, beleid, waarom, versie, vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.doeVoorstel({
        soort: 'beleid',
        beleid: { ...beleid, bron: beleid.bron.trim() },
        versie,
        waarom: toetsReden(waarom) ?? waarom,
      });
      return { klaar: await standUit(opslag, vandaag) };
    });
  }

  /** Een open voorstel over het beleid, ook dat van een collega. */
  trekVoorstelIn(beheerder: Beheerder, nummer: number): Promise<Beleidstand> {
    const object: Voorwerp = { objecttype: 'voorstel', objectId: String(nummer), doel: DOEL };
    return wijzigAlsBeheerder(this.transacties, beheerder, 'voorstel intrekken', object, async (opslag) => {
      const gevonden = await vergrendeldVoorstel(opslag, nummer);
      if (gevonden === null || gevonden.voorstel.soort !== 'beleid') return { weigering: 'niet gevonden' };
      const vandaag = this.vandaag();
      const fout = magIntrekken(gevonden.voorstel, laatsteBeleidsnummer(await opslag.parameters()), vandaag);
      if (fout !== null) return { weigering: fout };
      await opslag.trekVoorstelIn(nummer);
      return { klaar: await standUit(opslag, vandaag) };
    });
  }

  private stelVoorMet<T>(beheerder: Beheerder, werk: (opslag: Beheeropslag) => Promise<Uitkomst<T>>): Promise<T> {
    return wijzigAlsBeheerder(this.transacties, beheerder, VOORSTELLEN, BELEID, async (opslag) =>
      (await zonderInkomen(opslag)) ? { weigering: 'domein staat uit' } : werk(opslag),
    );
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}
