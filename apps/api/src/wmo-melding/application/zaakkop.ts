import type { Aanvulling } from '../../afwijzen/domain/aanvulling.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import type { MeldingGegevens } from './poorten.js';
import { regelVoor, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

// De kop van de zaak (R-052; AUD-060 en AUD-068): op het verslag, de documenten en het besluit staan dezelfde status en termijn als
// op het overzicht. Alleen voor de consulent aan wie de melding is toegewezen: de use case toetst eerst de toegang. Het zaaknummer en
// de cliënt staan er al naast. De raadpleging van dat onderdeel dekt de kop, met één auditregel; er komt geen tweede verzoek.

/** Hoe de zaak ervoor staat, berekend zoals in de werkvoorraad (R-002, R-004, R-027). */
export type Zaakkop = Pick<WerkvoorraadRegel, 'status' | 'termijn' | 'termijnstatus' | 'resterendeDagen'>;

/** Vaste velden (ADR-0024 P6); een test bewaakt dat er niets bij komt. */
export const ZAAKKOP_VELDEN = [
  'status',
  'termijn',
  'termijnstatus',
  'resterendeDagen',
] as const satisfies readonly (keyof Zaakkop)[];

export interface MetZaakkop {
  readonly zaakkop: Zaakkop;
}

/** Wat de termijn nodig heeft naast de melding zelf: de eerste verstrekking (R-013), de aanvraagdatum (R-025), het uitstel (R-089 van wmo-aanvraag) en de signaalgrenzen. */
export interface Termijnfeiten {
  /** ISO-tijdstip, of null. */
  readonly eersteVerstrekking: string | null;
  /** JJJJ-MM-DD, of null. */
  readonly aanvraagdatum: string | null;
  /** Weggelaten: geen. */
  readonly uitstel?: readonly Uitstelperiode[];
  /** De vraag om aanvulling (R-090 van wmo-aanvraag). Weggelaten: geen. */
  readonly aanvulling?: Aanvulling | undefined;
  /** Wat de gemeente over haar signaalgrenzen vastlegde (R-077). */
  readonly signaalgrenzen: readonly Signaalgrensrij[];
}

export function zaakkopVan(melding: MeldingGegevens, feiten: Termijnfeiten, peildatum: Kalenderdatum): Zaakkop {
  const { signaalgrenzen, ...data } = feiten;
  const { status, termijn, termijnstatus, resterendeDagen } = regelVoor(
    { ...melding, ...data },
    peildatum,
    signaalgrenzen,
  );
  return { status, termijn, termijnstatus, resterendeDagen };
}
