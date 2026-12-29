import type { Doel } from '../../autorisatie/domain/doel.js';
import { CONTROLES, type GeplandeControle, geplandeControles, staatAan } from '../../controle/domain/controle.js';
import { type Beleidsgevolgen, beleidsgevolgen } from '../../inkomen/domain/beleid.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beheerfout, LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import {
  inhoudsfout,
  magAfwijzen,
  magGoedkeuren,
  type Onderwerp,
  onderwerpVan,
  standVan,
  toetsReden,
  type Vastgelegd,
  type Voorstel,
  type Voorstelgevolgen,
  voorstelgevolgen,
} from '../domain/voorstel.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Voorstelrij } from './poorten.js';
import { type Beleidsbeeld, type Controlebeeld, type Voorstelbeeld, voorstelbeeld } from './voorstelbeeld.js';

// R-079 en R-080 De goedkeurder ziet wat een beheerder voorstelt, met de gevolgen van nu, en keurt het goed of wijst het af (ADR-0052, aanvulling 2026-12-29,
// deel 4). Alleen de rol `goedkeurder` met het doel `inrichting goedkeuren`; zonder die rol 403 zonder auditregel. Een voorstel wijzigen kan niet. Na
// goedkeuren staat de wijziging er meteen, met de ingangsdag van het voorstel. De database toetst het ook: een ander dan wie het voorstel deed, en
// precies de inhoud van het voorstel (migratie 0123).

const DOEL: Doel = 'inrichting goedkeuren';
const ONDERWERPEN = [...CONTROLES, 'beleid'] as const satisfies readonly Onderwerp[];

interface Eigen {
  /** Of de goedkeurder dit zelf voorstelde: dan beoordeelt een ander het. */
  readonly eigen: boolean;
}

export interface ControleTeBeoordelen extends Controlebeeld, Eigen {
  /** Of de controle vandaag aan staat, en wat er nu gepland staat. */
  readonly aan: boolean;
  readonly gepland: readonly GeplandeControle[];
  readonly gevolgen: Voorstelgevolgen;
}

export interface BeleidTeBeoordelen extends Beleidsbeeld, Eigen {
  /** Wat er nu geldt vanaf de ingangsdag, en wat er na de laatste dag geldt (R-080). */
  readonly gevolgen: Beleidsgevolgen;
}

export type TeBeoordelen = ControleTeBeoordelen | BeleidTeBeoordelen;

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
] as const satisfies readonly (keyof ControleTeBeoordelen)[];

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
      const vastgelegd = await leesVastgelegd(opslag);
      const aangeboden = await opslag.aangebodenPerToets();
      await opslag.schrijfAudit(auditregel(goedkeurder, 'raadplegen', voorwerp('overzicht')));
      const open: TeBeoordelen[] = [];
      // Alleen het laatste voorstel over een onderwerp kan nog open zijn.
      for (const onderwerp of ONDERWERPEN) {
        const laatste = await opslag.laatsteVoorstel(onderwerp);
        if (laatste === null) continue;
        const beeld = voorstelbeeld(laatste, vastgelegd, vandaag);
        if (beeld.status !== 'open') continue;
        await opslag.schrijfAudit(auditregel(goedkeurder, 'raadplegen', voorwerp(beeld.nummer)));
        const eigen = laatste.voorstel.door === goedkeurder.id;
        if (beeld.soort === 'beleid') {
          open.push({ ...beeld, gevolgen: beleidsgevolgen(vastgelegd.parameters, beeld.beleid), eigen });
          continue;
        }
        const { controles } = vastgelegd;
        open.push({
          ...beeld,
          aan: staatAan(controles, beeld.controle, vandaag),
          gepland: geplandeControles(controles, beeld.controle, vandaag),
          gevolgen: voorstelgevolgen(controles, beeld, aangeboden),
          eigen,
        });
      }
      const eerder = (await opslag.voorstellen(LAATSTE_WIJZIGINGEN + ONDERWERPEN.length + 1))
        .map((rij) => voorstelbeeld(rij, vastgelegd, vandaag))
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
      (voorstel, stand, vandaag, vastgelegd) =>
        magGoedkeuren(voorstel, stand, goedkeurder.id, vandaag) ?? inhoudsfout(voorstel, vastgelegd, vandaag),
      (opslag, voorstel) => opslag.keurVoorstelGoed(voorstel),
    );
  }

  wijsAf(goedkeurder: Beheerder, nummer: number, reden: string): Promise<Voorstelbeeld> {
    return this.beoordeel(
      goedkeurder,
      nummer,
      'afwijzen',
      (voorstel, stand, vandaag) => magAfwijzen(voorstel, stand, goedkeurder.id, reden, vandaag),
      (opslag) => opslag.wijsVoorstelAf(nummer, toetsReden(reden) ?? reden),
    );
  }

  /** Eerst de lock op het onderwerp, dan lezen en toetsen: zo telt één oordeel, en wijzigt niemand er iets aan ertussen (LES-0015). */
  private beoordeel(
    goedkeurder: Beheerder,
    nummer: number,
    handeling: string,
    mag: (voorstel: Voorstel, stand: number, vandaag: Kalenderdatum, vastgelegd: Vastgelegd) => Beheerfout | null,
    werk: (opslag: Beheeropslag, voorstel: Voorstel) => Promise<void>,
  ): Promise<Voorstelbeeld> {
    return wijzigAlsBeheerder(this.transacties, goedkeurder, handeling, voorwerp(nummer), async (opslag) => {
      const gevonden = await vergrendeldVoorstel(opslag, nummer);
      if (gevonden === null) return { weigering: 'niet gevonden' };
      const vandaag = this.vandaag();
      const vastgelegd = await leesVastgelegd(opslag);
      const stand = standVan(vastgelegd, onderwerpVan(gevonden.voorstel));
      const fout = mag(gevonden.voorstel, stand, vandaag, vastgelegd);
      if (fout !== null) return { weigering: fout };
      await werk(opslag, gevonden.voorstel);
      const daarna = (await opslag.voorstel(nummer)) ?? gevonden;
      return { klaar: voorstelbeeld(daarna, await leesVastgelegd(opslag), vandaag) };
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}

const leesVastgelegd = async (opslag: Beheeropslag): Promise<Vastgelegd> => ({
  controles: await opslag.controles(),
  parameters: await opslag.parameters(),
});

/** Waar een voorstel over gaat, verandert nooit. Of het is afgehandeld wel: dat leest de tweede keer, met de lock. */
export async function vergrendeldVoorstel(opslag: Beheeropslag, nummer: number): Promise<Voorstelrij | null> {
  const gevonden = await opslag.voorstel(nummer);
  if (gevonden === null) return null;
  const onderwerp = onderwerpVan(gevonden.voorstel);
  await (onderwerp === 'beleid' ? opslag.vergrendelBeleid() : opslag.vergrendelControle(onderwerp));
  return opslag.voorstel(nummer);
}
