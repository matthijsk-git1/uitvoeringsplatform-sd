import type { Controle } from '../../controle/domain/controle.js';
import type { Beleidswens } from '../../inkomen/domain/beleid.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  onderwerpVan,
  type SoortVoorstel,
  standVan,
  type Vastgelegd,
  type Voorstelgevolgen,
  type Voorstelstatus,
  voorstelstatus,
} from '../domain/voorstel.js';
import type { Voorstelrij, Wie } from './poorten.js';

// Hoe een voorstel eruitziet voor de beheerder en voor de goedkeurder (R-079 en R-080): hetzelfde beeld.

interface Voorstelkop {
  readonly nummer: number;
  readonly ingangsdag: Kalenderdatum;
  readonly waarom: string;
  readonly door: Wie;
  readonly tijdstip: Date;
  readonly status: Voorstelstatus;
  /** Wie het goedkeurde, afwees of introk; null zolang niemand dat deed. De reden alleen bij afwijzen. */
  readonly afgehandeld: { readonly tijdstip: Date; readonly door: Wie; readonly reden: string | null } | null;
}

export interface Controlebeeld extends Voorstelkop {
  readonly controle: Controle;
  readonly soort: SoortVoorstel;
}

export interface Beleidsbeeld extends Voorstelkop {
  readonly soort: 'beleid';
  readonly beleid: Beleidswens;
}

export type Voorstelbeeld = Controlebeeld | Beleidsbeeld;

/** Vaste velden van het antwoord (BE-I1). */
const KOP = ['nummer', 'ingangsdag', 'waarom', 'door', 'tijdstip', 'status', 'afgehandeld'] as const;
export const VOORSTELVELDEN = {
  voorstel: [...KOP, 'controle', 'soort'],
  beleidsvoorstel: [...KOP, 'soort', 'beleid'],
  beleid: [
    'vrijgesteldPercentage',
    'draagkrachtpercentage',
    'draagkrachtperiode',
    'drempelbedragToepassen',
    'eigenDrempelbedrag',
    'aanvraagtermijn',
    'bron',
    'ingangsdag',
    'laatsteDag',
  ],
  gevolgen: ['vervalt', 'eenPersoon', 'weerAan'],
} as const satisfies {
  readonly voorstel: readonly (keyof Controlebeeld)[];
  readonly beleidsvoorstel: readonly (keyof Beleidsbeeld)[];
  readonly beleid: readonly (keyof Beleidswens)[];
  readonly gevolgen: readonly (keyof Voorstelgevolgen)[];
};

export function voorstelbeeld(rij: Voorstelrij, vastgelegd: Vastgelegd, vandaag: Kalenderdatum): Voorstelbeeld {
  const { voorstel, tijdstip, door, afgehandeld } = rij;
  const { nummer, ingangsdag, waarom } = voorstel;
  const status = voorstelstatus(voorstel, standVan(vastgelegd, onderwerpVan(voorstel)), vandaag);
  const kop = { nummer, ingangsdag, waarom, door, tijdstip, status, afgehandeld };
  return voorstel.soort === 'beleid'
    ? { ...kop, soort: voorstel.soort, beleid: voorstel.beleid }
    : { ...kop, controle: voorstel.controle, soort: voorstel.soort };
}

export const isControlebeeld = (beeld: Voorstelbeeld): beeld is Controlebeeld => beeld.soort !== 'beleid';
