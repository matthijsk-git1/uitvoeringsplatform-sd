import type { Controle, Controlerij } from '../../controle/domain/controle.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type SoortVoorstel, type Voorstelgevolgen, type Voorstelstatus, voorstelstatus } from '../domain/voorstel.js';
import type { Voorstelrij, Wie } from './poorten.js';

// Hoe een voorstel eruitziet voor de beheerder en voor de goedkeurder (R-079): hetzelfde beeld.

export interface Voorstelbeeld {
  readonly nummer: number;
  readonly controle: Controle;
  readonly soort: SoortVoorstel;
  readonly ingangsdag: Kalenderdatum;
  readonly waarom: string;
  readonly door: Wie;
  readonly tijdstip: Date;
  readonly status: Voorstelstatus;
  /** Wie het goedkeurde, afwees of introk; null zolang niemand dat deed. De reden alleen bij afwijzen. */
  readonly afgehandeld: { readonly tijdstip: Date; readonly door: Wie; readonly reden: string | null } | null;
}

/** Vaste velden van het antwoord (BE-I1). */
export const VOORSTELVELDEN = {
  voorstel: ['nummer', 'controle', 'soort', 'ingangsdag', 'waarom', 'door', 'tijdstip', 'status', 'afgehandeld'],
  gevolgen: ['vervalt', 'eenPersoon', 'weerAan'],
} as const satisfies {
  readonly voorstel: readonly (keyof Voorstelbeeld)[];
  readonly gevolgen: readonly (keyof Voorstelgevolgen)[];
};

export function voorstelbeeld(
  { voorstel, tijdstip, door, afgehandeld }: Voorstelrij,
  rijen: readonly Controlerij[],
  vandaag: Kalenderdatum,
): Voorstelbeeld {
  const { nummer, controle, soort, ingangsdag, waarom } = voorstel;
  const status = voorstelstatus(voorstel, rijen, vandaag);
  return { nummer, controle, soort, ingangsdag, waarom, door, tijdstip, status, afgehandeld };
}
