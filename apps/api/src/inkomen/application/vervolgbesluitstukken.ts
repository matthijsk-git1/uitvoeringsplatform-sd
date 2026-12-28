import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { betaalstandVan, isBetaald } from '../domain/betaling.js';
import { type Besluittekst, isVervolgkern, type VastgesteldBesluit } from '../domain/inkomensbesluit.js';
import { isStuktaak, type Vervolg } from '../domain/vervolg.js';
import { schrijfVervolgbesluit, type Vervolgbelet } from '../domain/vervolgbesluit.js';
import { hoogste } from './beoordeling-lezen.js';
import { leesVervolg, type Vervolgstand } from './vervolg-lezen.js';
import {
  type Besluitoverzicht,
  type Besluitverloop,
  EERSTE_BESLUIT,
  leesBesluit,
  naamVanGemeente,
  tekstVan,
  verloopVan,
} from './inkomensbesluitstukken.js';
import type { Inkomensaanvraag } from './inkomensopslag.js';
import type { BesluitInDeReeks, Inkomenswerkopslag } from './inkomenswerkopslag.js';

// R-068 en R-070 Waar een besluit na de toekenning op rust, en wat er al over is vastgelegd (docs/context/inkomen/regels.md; ADR-0047; V-I8, V-I18). Voor de
// consulent en de inkomensbesluitvormer dezelfde functie, zoals bij het eerste besluit.
// Het rust op de berekening van het eerste besluit en op alle feiten van nu. Komt er een feit of een stuk bij, komt de betaling terug of verandert het meeste dat terug te
// vorderen is, dan vervalt een aanbieding vanzelf: dat staat nergens, het volgt hieruit.

export interface Vervolgbesluitoverzicht extends Besluitverloop {
  /** Null zonder toekenning. */
  readonly vervolg: Vervolg | null;
  /** Waarom er nu geen besluit is voor te bereiden, of null. */
  readonly belet: Vervolgbelet | null;
  /** Het volgnummer van het laatste feit; het scherm stuurt het terug bij het opslaan. */
  readonly feit: number;
  /** De berekening van het eerste besluit; 0 zonder toekenning. */
  readonly berekening: number;
  readonly bijBesluit: number | null;
  /** Elk vastgesteld besluit bij de aanvraag, op volgorde. */
  readonly reeks: readonly BesluitInDeReeks[];
  readonly tekst: Besluittekst | VastgesteldBesluit | null;
}

async function beletVan(
  opslag: Inkomenswerkopslag,
  aanvraag: string,
  { vervolg, reeks, taken }: Vervolgstand,
): Promise<Vervolgbelet | null> {
  if (vervolg === null) return 'geen toekenning';
  if (reeks.at(-1)?.bekendmaking === undefined) return 'vorig besluit nog niet bekendgemaakt';
  if (taken.some(isStuktaak)) return 'stuk nog niet beoordeeld';
  if (vervolg.hoogstens === 0) return 'niets terug te vorderen';
  const opdracht = await opslag.laatsteBetaalopdracht(aanvraag);
  return opdracht !== undefined && isBetaald(betaalstandVan(opdracht)) ? null : 'betaling niet uitgevoerd';
}

/** Het besluit na het laatste dat is bekendgemaakt. Moet een later besluit nog op de post, dan is dat het. */
export async function leesVervolgbesluit(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  gemeente: GemeenteId,
  vandaag: Kalenderdatum,
): Promise<Vervolgbesluitoverzicht> {
  const { id } = aanvraag;
  const stand = await leesVervolg(opslag, id, vandaag);
  const { vervolg, reeks, bijBesluit } = stand;
  const laatste = reeks.at(-1);
  const nogTeVersturen =
    laatste !== undefined && laatste.volgnummer > EERSTE_BESLUIT && laatste.bekendmaking === undefined;
  const volgnummer = nogTeVersturen ? laatste.volgnummer : (laatste?.volgnummer ?? 0) + 1;
  const belet = await beletVan(opslag, id, stand);
  const feit = hoogste(await opslag.feiten(id));
  const ondertekening = await opslag.ondertekening();
  const verloop = verloopVan(
    volgnummer,
    await opslag.besluitstukken(id, volgnummer),
    ondertekening,
    ({ kern, rustOp }) =>
      belet === null && rustOp.feit === feit && isVervolgkern(kern) && kern.hoogstens === vervolg?.hoogstens,
  );
  const { concept, besluit, veranderd } = verloop;
  const [eerste] = reeks;
  const schrijf = (): Besluittekst | null =>
    concept === undefined || veranderd || !isVervolgkern(concept.kern) || vervolg === null || eerste === undefined
      ? null
      : schrijfVervolgbesluit({
          gemeente: naamVanGemeente(gemeente),
          aanvraagdatum: aanvraag.datumVanOntvangst,
          kern: concept.kern,
          motivering: concept.keuzes.motivering,
          vervolg,
          eerste: eerste.besluit,
          ondertekening,
        });
  const eersteStukken = vervolg === null ? undefined : (await opslag.besluitstukken(id, EERSTE_BESLUIT)).concept;
  return {
    ...verloop,
    vervolg,
    belet,
    feit,
    berekening: eersteStukken?.rustOp.berekening ?? 0,
    bijBesluit,
    reeks,
    tekst: besluit ?? schrijf(),
  };
}

/** Het besluit waar nu aan wordt gewerkt: het eerste, of een later. */
export type OpenBesluit = Besluitverloop & {
  readonly tekst: Besluittekst | VastgesteldBesluit | null;
  /** Precies een van de twee. */
  readonly eerste: Besluitoverzicht | null;
  readonly later: Vervolgbesluitoverzicht | null;
};

export async function leesOpenBesluit(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  gemeente: GemeenteId,
  vandaag: Kalenderdatum,
): Promise<OpenBesluit> {
  if ((await opslag.vastgesteldeBesluiten(aanvraag.id)).length === 0) {
    const eerste = await leesBesluit(opslag, aanvraag, vandaag);
    return { ...eerste, tekst: tekstVan(eerste, aanvraag, gemeente), eerste, later: null };
  }
  const later = await leesVervolgbesluit(opslag, aanvraag, gemeente, vandaag);
  return { ...later, eerste: null, later };
}
