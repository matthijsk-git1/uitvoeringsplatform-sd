import type { Doel } from '../../autorisatie/domain/doel.js';
import {
  type Controlerij,
  CONTROLES,
  type GeplandeControle,
  geplandeControles,
  staatAan,
} from '../../controle/domain/controle.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beheerfout, LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import {
  magAfwijzen,
  magGoedkeuren,
  toetsReden,
  type Voorstel,
  type Voorstelgevolgen,
  voorstelgevolgen,
} from '../domain/voorstel.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Voorstelrij } from './poorten.js';
import { type Voorstelbeeld, voorstelbeeld } from './voorstelbeeld.js';

// R-079 De goedkeurder ziet wat een beheerder voorstelt, met de gevolgen van nu, en keurt het goed of wijst het af (ADR-0052, aanvulling 2026-12-29,
// deel 4). Alleen de rol `goedkeurder` met het doel `inrichting goedkeuren`; zonder die rol 403 zonder auditregel. Een voorstel wijzigen kan niet. Na
// goedkeuren staat de wijziging er meteen, met de ingangsdag van het voorstel. De database toetst het ook: een ander dan wie het voorstel deed, en
// precies de inhoud van het voorstel (migratie 0123).

const DOEL: Doel = 'inrichting goedkeuren';

export interface TeBeoordelen extends Voorstelbeeld {
  /** Of de controle vandaag aan staat, en wat er nu gepland staat. */
  readonly aan: boolean;
  readonly gepland: readonly GeplandeControle[];
  readonly gevolgen: Voorstelgevolgen;
  /** Of de goedkeurder dit zelf voorstelde: dan beoordeelt een ander het. */
  readonly eigen: boolean;
}

export interface Voorstellen {
  /** Wat op een oordeel wacht, wat het eerst ingaat bovenaan. */
  readonly open: readonly TeBeoordelen[];
  /** Wat is afgehandeld of vanzelf verviel, het nieuwste eerst. */
  readonly eerder: readonly Voorstelbeeld[];
  /** Of er oudere voorstellen zijn dan deze. */
  readonly meer: boolean;
}

/** De velden die een open voorstel erbij heeft (BE-I1). */
export const BEOORDEELVELDEN = [
  'aan',
  'gepland',
  'gevolgen',
  'eigen',
] as const satisfies readonly (keyof TeBeoordelen)[];

const voorwerp = (nummer: number | 'overzicht'): Voorwerp => ({
  objecttype: 'voorstel',
  objectId: String(nummer),
  doel: DOEL,
});

export class VoorstellenGoedkeuren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Per open voorstel een eigen auditregel: daar staat waarom een collega iets wil. Eén regel voor wat er eerder was. */
  async bekijken(goedkeurder: Beheerder): Promise<Voorstellen> {
    eisBeheerder(goedkeurder, DOEL);
    return this.transacties.binnen(goedkeurder.gemeente, goedkeurder.id, async (opslag) => {
      const vandaag = this.vandaag();
      const rijen = await opslag.controles();
      const aangeboden = await opslag.aangebodenPerToets();
      await opslag.schrijfAudit(auditregel(goedkeurder, 'raadplegen', voorwerp('overzicht')));
      const open: TeBeoordelen[] = [];
      // Alleen het laatste voorstel van een controle kan nog open zijn.
      for (const controle of CONTROLES) {
        const laatste = await opslag.laatsteVoorstel(controle);
        if (laatste === null) continue;
        const beeld = voorstelbeeld(laatste, rijen, vandaag);
        if (beeld.status !== 'open') continue;
        await opslag.schrijfAudit(auditregel(goedkeurder, 'raadplegen', voorwerp(beeld.nummer)));
        open.push({
          ...beeld,
          aan: staatAan(rijen, controle, vandaag),
          gepland: geplandeControles(rijen, controle, vandaag),
          gevolgen: voorstelgevolgen(rijen, laatste.voorstel, aangeboden),
          eigen: laatste.voorstel.door === goedkeurder.id,
        });
      }
      const eerder = (await opslag.voorstellen(LAATSTE_WIJZIGINGEN + CONTROLES.length + 1))
        .map((rij) => voorstelbeeld(rij, rijen, vandaag))
        .filter(({ status }) => status !== 'open');
      return {
        open: open.sort((x, y) => x.ingangsdag.localeCompare(y.ingangsdag)),
        eerder: eerder.slice(0, LAATSTE_WIJZIGINGEN),
        meer: eerder.length > LAATSTE_WIJZIGINGEN,
      };
    });
  }

  keurGoed(goedkeurder: Beheerder, nummer: number): Promise<Voorstelbeeld> {
    return this.beoordeel(
      goedkeurder,
      nummer,
      'goedkeuren',
      (voorstel, rijen, vandaag) => magGoedkeuren(voorstel, rijen, goedkeurder.id, vandaag),
      (opslag, voorstel) => opslag.keurVoorstelGoed(voorstel),
    );
  }

  wijsAf(goedkeurder: Beheerder, nummer: number, reden: string): Promise<Voorstelbeeld> {
    return this.beoordeel(
      goedkeurder,
      nummer,
      'afwijzen',
      (voorstel, rijen, vandaag) => magAfwijzen(voorstel, rijen, goedkeurder.id, reden, vandaag),
      (opslag) => opslag.wijsVoorstelAf(nummer, toetsReden(reden) ?? reden),
    );
  }

  /** Eerst de lock op de controle, dan lezen en toetsen: zo telt één oordeel, en wijzigt niemand de controle ertussen (LES-0015). */
  private beoordeel(
    goedkeurder: Beheerder,
    nummer: number,
    handeling: string,
    mag: (voorstel: Voorstel, rijen: readonly Controlerij[], vandaag: Kalenderdatum) => Beheerfout | null,
    werk: (opslag: Beheeropslag, voorstel: Voorstel) => Promise<void>,
  ): Promise<Voorstelbeeld> {
    return wijzigAlsBeheerder(this.transacties, goedkeurder, handeling, voorwerp(nummer), async (opslag) => {
      const gevonden = await vergrendeldVoorstel(opslag, nummer);
      if (gevonden === null) return { weigering: 'niet gevonden' };
      const vandaag = this.vandaag();
      const fout = mag(gevonden.voorstel, await opslag.controles(), vandaag);
      if (fout !== null) return { weigering: fout };
      await werk(opslag, gevonden.voorstel);
      const daarna = (await opslag.voorstel(nummer)) ?? gevonden;
      return { klaar: voorstelbeeld(daarna, await opslag.controles(), vandaag) };
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}

/** Over welke controle een voorstel gaat, verandert nooit. Of het is afgehandeld wel: dat leest de tweede keer, met de lock. */
export async function vergrendeldVoorstel(opslag: Beheeropslag, nummer: number): Promise<Voorstelrij | null> {
  const gevonden = await opslag.voorstel(nummer);
  if (gevonden === null) return null;
  await opslag.vergrendelControle(gevonden.voorstel.controle);
  return opslag.voorstel(nummer);
}
