import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leesAanvulling } from './aanvulling-lezen.js';
import type { EigenAanvraag } from './eigen-aanvraag.js';
import type { Inkomenswerkopslag } from './inkomenswerkopslag.js';
import { type BijstandswerkRegel, inwonerVan, regelVan, voortgangVan } from './voortgang.js';

// De kop van de zaak (R-072 van inkomen; AUD-060 en AUD-068): op elk onderdeel van een aanvraag dezelfde stand en termijn als op het overzicht. Alleen voor de
// inkomensconsulent bij wie de aanvraag nu ligt, met hetzelfde doel; de use case toetst dat eerst. De raadpleging van dat onderdeel dekt de kop, dus er komt
// geen auditregel bij. Ook het antwoord op vastleggen heeft de kop, want daarna kan de stand anders zijn.

export interface Bijstandszaakkop extends Pick<
  BijstandswerkRegel,
  | 'beslissing'
  | 'termijn'
  | 'stand'
  | 'buitenDeRoute'
  | 'besluit'
  | 'rekeningnummerNodig'
  | 'vervolgNodig'
  | 'sluitenNodig'
> {
  /** Nooit loggen. De leeftijd staat alleen op het overzicht. */
  readonly inwoner: { readonly naam: string };
}

export interface MetBijstandszaakkop {
  readonly zaakkop: Bijstandszaakkop;
}

/** Vaste velden, ook genest: een test bewaakt dat er niets bij komt. Nooit een BSN, een geboortedatum of een rekeningnummer. */
export const BIJSTANDSZAAKKOP_VELDEN = {
  zaakkop: [
    'inwoner',
    'beslissing',
    'termijn',
    'stand',
    'buitenDeRoute',
    'besluit',
    'rekeningnummerNodig',
    'vervolgNodig',
    'sluitenNodig',
  ],
  inwoner: ['naam'],
} as const satisfies {
  readonly zaakkop: readonly (keyof Bijstandszaakkop)[];
  readonly inwoner: readonly (keyof Bijstandszaakkop['inwoner'])[];
};

export async function bijstandszaakkopVan(
  opslag: Inkomenswerkopslag,
  gemeente: GemeenteId,
  aanvraag: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<Bijstandszaakkop> {
  const aanvulling = await leesAanvulling(opslag, aanvraag.id);
  const voortgang = await voortgangVan(opslag, aanvraag, aanvulling, gemeente, vandaag);
  const feiten = await opslag.feiten(aanvraag.id);
  const regel = regelVan(aanvraag, feiten, aanvulling, voortgang, vandaag, await opslag.signaalgrenzen());
  return {
    inwoner: { naam: (await inwonerVan(opslag, aanvraag)).naam },
    beslissing: regel.beslissing,
    termijn: regel.termijn,
    stand: regel.stand,
    buitenDeRoute: regel.buitenDeRoute,
    besluit: regel.besluit,
    rekeningnummerNodig: regel.rekeningnummerNodig,
    vervolgNodig: regel.vervolgNodig,
    sluitenNodig: regel.sluitenNodig,
  };
}
