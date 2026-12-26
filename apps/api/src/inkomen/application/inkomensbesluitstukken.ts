import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bijstandsberekening } from '../domain/bijstandsberekening.js';
import {
  besluitfout,
  type Besluitkern,
  type Besluitkeuzes,
  type Besluitstand,
  type Besluittekst,
  type Besluitvoorstel,
  isZelfdeKern,
  isZelfdeOndertekening,
  kernVan,
  type Ondertekening,
  schrijfBesluit,
  standVanBesluit,
  voorstelUit,
} from '../domain/inkomensbesluit.js';
import { leesBeoordeling } from './bijstand-beoordelen.js';
import { leesBerekening } from './bijstand-berekenen.js';
import type { Inkomensaanvraag } from './inkomensopslag.js';
import type { Besluitconcept, Inkomenswerkopslag, Onderbouwing } from './inkomenswerkopslag.js';

// R-068 Waar een besluit op rust, en wat er al over is vastgelegd (docs/context/inkomen/regels.md; ADR-0047). Voor de consulent en de
// inkomensbesluitvormer dezelfde functie, zodat ze nooit iets anders zien.
// Een concept hoort bij één beoordeling, één berekening en de feiten van dat moment. Komt er iets bij of klopt de berekening niet meer, dan vervalt een
// aanbieding vanzelf: dat staat nergens, het volgt hieruit.

export const BESLUIT = 'inkomensbesluit';

/** Het eerste besluit in de reeks (ADR-0047); een volgend komt met stap I8. */
export const EERSTE_BESLUIT = 1;

export interface Besluitoverzicht {
  readonly buitenDeRoute: boolean;
  readonly voorstel: Besluitvoorstel;
  /** Waar een concept van nu op zou rusten. */
  readonly rustOp: Onderbouwing;
  /** De berekening waar het voorstel uit volgt; null als er niets te rekenen was. */
  readonly berekening: Bijstandsberekening | null;
  readonly ondertekening: Ondertekening;
  readonly concept: Besluitconcept | undefined;
  /** Er is na het opslaan iets veranderd waar het concept op rust: sla het opnieuw op. */
  readonly veranderd: boolean;
  /** Het concept is aangeboden, maar daarna wijzigde de gemeente wie er ondertekent. */
  readonly inrichtingVeranderd: boolean;
  readonly stand: Besluitstand;
  readonly voorbereiders: readonly string[];
}

export const isZelfdeOnderbouwing = (a: Onderbouwing, b: Onderbouwing): boolean =>
  a.beoordeling === b.beoordeling && a.berekening === b.berekening && a.feit === b.feit;

/** Wat het voorstel van nu met deze keuzes wordt; null als ze er niet bij passen. */
export function kernMet(voorstel: Besluitvoorstel, keuzes: Besluitkeuzes): Besluitkern | null {
  return voorstel.soort === 'geen' || besluitfout(voorstel, keuzes) !== null ? null : kernVan(voorstel, keuzes);
}

export async function leesBesluit(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  vandaag: Kalenderdatum,
): Promise<Besluitoverzicht> {
  const beoordeling = await leesBeoordeling(opslag, aanvraag, vandaag);
  const laatste = await leesBerekening(opslag, aanvraag, vandaag);
  const ondertekening = await opslag.ondertekening();
  const { concept, aanbieding, voorbereiders } = await opslag.besluitstukken(aanvraag.id, EERSTE_BESLUIT);

  const voorstel = voorstelUit(beoordeling.uitkomst, laatste ?? null);
  // Alleen als de beoordeling om een bedrag vraagt, rust het besluit op een berekening.
  const rekent = beoordeling.uitkomst?.uitkomst === 'rekenen';
  const rustOp: Onderbouwing = {
    beoordeling: beoordeling.versie,
    berekening: rekent ? (laatste?.volgnummer ?? null) : null,
    feit: Math.max(0, ...beoordeling.feiten.map((f) => f.volgnummer)),
  };
  const kern = concept ? kernMet(voorstel, concept.keuzes) : null;
  const veranderd =
    concept !== undefined &&
    !(kern !== null && isZelfdeKern(kern, concept.kern) && isZelfdeOnderbouwing(concept.rustOp, rustOp));
  const inrichtingVeranderd =
    aanbieding !== undefined && !isZelfdeOndertekening(aanbieding.ondertekening, ondertekening);
  return {
    buitenDeRoute: beoordeling.buitenDeRoute.length > 0,
    voorstel,
    rustOp,
    berekening: rekent && laatste !== undefined && !laatste.verouderd ? laatste.berekening : null,
    ondertekening,
    concept,
    veranderd,
    inrichtingVeranderd,
    stand: standVanBesluit({
      versie: concept?.versie ?? 0,
      aangeboden: aanbieding !== undefined && !veranderd && !inrichtingVeranderd,
    }),
    voorbereiders,
  };
}

const naamVanGemeente = (gemeente: GemeenteId): string => gemeente.charAt(0).toUpperCase() + gemeente.slice(1);

/** De brief zoals ze met dit concept wordt; null zonder concept, of als het niet meer past bij wat er nu ligt. */
export function tekstVan(
  { concept, veranderd, berekening, ondertekening }: Besluitoverzicht,
  aanvraag: Pick<Inkomensaanvraag, 'datumVanOntvangst'>,
  gemeente: GemeenteId,
): Besluittekst | null {
  if (concept === undefined || veranderd) return null;
  return schrijfBesluit({
    gemeente: naamVanGemeente(gemeente),
    aanvraagdatum: aanvraag.datumVanOntvangst,
    kern: concept.kern,
    keuzes: concept.keuzes,
    berekening,
    ondertekening,
  });
}
