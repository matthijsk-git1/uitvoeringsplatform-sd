import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { naamVan } from '../../personen/domain/naam.js';
import type { Besluitstand } from '../domain/besluit.js';
import { type LopendeTermijn, lopendeTermijn } from '../domain/termijnstatus.js';
import { type Jeugdstand, standVan } from '../domain/toewijzen.js';
import { beslissingVoor } from './beslissing.js';
import { leesBesluit } from './besluitstukken.js';
import type { EigenAanvraag } from './eigen-aanvraag.js';
import type { Jeugdwerkopslag } from './jeugdwerkopslag.js';

// De kop van de zaak (R-041 van jeugd; AUD-060 en AUD-068): op de beoordeling, de documenten en het besluit staat dezelfde kop als
// op het overzicht. Alleen voor de jeugdconsulent bij wie de aanvraag nu ligt, met hetzelfde doel; de use case toetst dat eerst. De
// raadpleging van dat onderdeel dekt de kop, met dezelfde auditregels als voorheen.

export interface Jeugdzaakkop {
  /** Nooit loggen. */
  readonly kind: { readonly naam: string; readonly leeftijd: number | null };
  /** Null na een verwijzing: dan is er geen aanvrager (R-111). */
  readonly aanvrager: { readonly naam: string } | null;
  readonly stand: Jeugdstand;
  /** Hoe dringend het besluit is (R-038); null als er geen beslistermijn loopt. */
  readonly termijn: LopendeTermijn | null;
}

export interface MetJeugdzaakkop {
  readonly zaakkop: Jeugdzaakkop;
}

/** Vaste velden, ook genest (ADR-0024 P6): een test bewaakt dat er niets bij komt. Nooit een BSN of een geboortedatum. */
export const JEUGDZAAKKOP_VELDEN = {
  zaakkop: ['kind', 'aanvrager', 'stand', 'termijn'],
  kind: ['naam', 'leeftijd'],
  aanvrager: ['naam'],
} as const satisfies {
  readonly zaakkop: readonly (keyof Jeugdzaakkop)[];
  readonly kind: readonly (keyof Jeugdzaakkop['kind'])[];
  readonly aanvrager: readonly (keyof NonNullable<Jeugdzaakkop['aanvrager']>)[];
};

/** De beslistermijn zoals ze nu loopt: niet na het bekendmaken en niet na het sluiten (R-038). */
export const termijnVan = (
  aanvraag: Pick<EigenAanvraag, 'weg' | 'datumVanOntvangst' | 'uitstel' | 'aanvulling' | 'geslotenOp'>,
  besluit: Besluitstand,
  vandaag: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): LopendeTermijn | null =>
  lopendeTermijn(
    { ...beslissingVoor(aanvraag, vandaag), loopt: besluit !== 'bekendgemaakt' && aanvraag.geslotenOp === null },
    vandaag,
    grenzen,
  );

export async function jeugdzaakkopVan(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<Jeugdzaakkop> {
  const kind = await opslag.wieIs(aanvraag.jeugdige);
  const { stand: besluit } = await leesBesluit(opslag, aanvraag, vandaag);
  return {
    kind: {
      naam: naamVan(kind),
      leeftijd: kind?.geboortedatum ? leeftijdOp(kalenderdatum(kind.geboortedatum), vandaag) : null,
    },
    aanvrager: aanvraag.aanvrager === null ? null : { naam: naamVan(await opslag.wieIs(aanvraag.aanvrager)) },
    stand: standVan(aanvraag.toewijzing, aanvraag.geslotenOp),
    termijn: termijnVan(aanvraag, besluit, vandaag, await opslag.signaalgrenzen()),
  };
}
