import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type NietBehandelen, nietBehandelenOp } from '../domain/aanvulling.js';
import type { Bekendmaking } from '../domain/bekendmaking.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import type { Bijstandsberekening } from '../domain/bijstandsberekening.js';
import type { Centen } from '../domain/centen.js';
import {
  type Besluitstand,
  type Besluittekst,
  type Besluitvoorstel,
  isZelfdeKern,
  isZelfdeOndertekening,
  kernVan,
  type Ondertekening,
  schrijfBesluit,
  standVanBesluit,
  type VastgesteldBesluit,
  voorstelUit,
} from '../domain/inkomensbesluit.js';
import { feitenVoorDeBeoordeling } from '../domain/inkomensfeit.js';
import { leesBeoordeling } from './bijstand-beoordelen.js';
import { leesBerekening } from './bijstand-berekenen.js';
import type { Inkomensaanvraag } from './inkomensopslag.js';
import type { Besluitconcept, Besluitstukken, Inkomenswerkopslag, Onderbouwing } from './inkomenswerkopslag.js';

// R-068 Waar een besluit op rust, en wat er al over is vastgelegd (docs/context/inkomen/regels.md; ADR-0047). Voor de consulent en de
// inkomensbesluitvormer dezelfde functie, zodat ze nooit iets anders zien.
// Een concept hoort bij één beoordeling, één berekening en de feiten van dat moment. Komt er iets bij of klopt de berekening niet meer, dan vervalt een
// aanbieding vanzelf: dat staat nergens, het volgt hieruit.

export const BESLUIT = 'inkomensbesluit';

/** Het eerste besluit in de reeks (ADR-0047); een volgend komt met stap I8. */
export const EERSTE_BESLUIT = 1;

export interface Besluitoverzicht {
  readonly buitenDeRoute: boolean;
  readonly beoordeling: Beoordeling;
  readonly voorstel: Besluitvoorstel;
  /** Of niet behandelen nu kan, en is er al een besluit, of het toen kon (B-007 art. 4:5). */
  readonly kanNietBehandelen: NietBehandelen | null;
  /** Waar een concept van nu op zou rusten. */
  readonly rustOp: Onderbouwing;
  /** De berekening waar het voorstel uit volgt; null als er niets te rekenen was, of de gemeente de aanvraag niet behandelt. */
  readonly berekening: Bijstandsberekening | null;
  /** Een ander besluit verbruikte intussen draagkracht: dit is er nu nog over. Null als dat niet speelt. */
  readonly draagkrachtNu: Centen | null;
  readonly ondertekening: Ondertekening;
  readonly concept: Besluitconcept | undefined;
  /** Er is na het opslaan iets veranderd waar het concept op rust: sla het opnieuw op. */
  readonly veranderd: boolean;
  /** Het concept is aangeboden, maar daarna wijzigde de gemeente wie er ondertekent. */
  readonly inrichtingVeranderd: boolean;
  readonly stand: Besluitstand;
  readonly ooitAangeboden: boolean;
  readonly terugsturing: Besluitstukken['terugsturing'];
  readonly besluit: VastgesteldBesluit | undefined;
  readonly bekendmaking: Bekendmaking | undefined;
  readonly voorbereiders: readonly string[];
}

export const isZelfdeOnderbouwing = (a: Onderbouwing, b: Onderbouwing): boolean =>
  a.beoordeling === b.beoordeling && a.berekening === b.berekening && a.feit === b.feit;

export async function leesBesluit(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  vandaag: Kalenderdatum,
): Promise<Besluitoverzicht> {
  const beoordeling = await leesBeoordeling(opslag, aanvraag, vandaag);
  const laatste = await leesBerekening(opslag, aanvraag, vandaag);
  const ondertekening = await opslag.ondertekening();
  const stukken = await opslag.besluitstukken(aanvraag.id, EERSTE_BESLUIT);
  const { concept, aanbieding, terugsturing, besluit, bekendmaking, ooitAangeboden, voorbereiders } = stukken;

  const voorstel = voorstelUit(beoordeling.uitkomst, laatste ?? null);
  const aanvulling = (await opslag.aanvullingen([aanvraag.id])).get(aanvraag.id);
  const kanNietBehandelen = nietBehandelenOp(aanvulling, besluit?.dagtekening ?? vandaag);
  // Alleen als de beoordeling om een bedrag vraagt, rust het besluit op een berekening.
  const rekent = beoordeling.uitkomst?.uitkomst === 'rekenen';
  const rustOp: Onderbouwing = {
    beoordeling: beoordeling.versie,
    berekening: rekent ? (laatste?.volgnummer ?? null) : null,
    feit: Math.max(0, ...beoordeling.feiten.map((f) => f.volgnummer)),
  };
  const kern = concept ? kernVan({ voorstel, kanNietBehandelen }, concept.keuzes) : null;
  // Een besluit om niet te behandelen rekent niets en verbruikt geen draagkracht.
  const metBedrag = rekent && concept?.keuzes.nietBehandelen !== true;
  const veranderd =
    besluit === undefined &&
    concept !== undefined &&
    !(kern !== null && isZelfdeKern(kern, concept.kern) && isZelfdeOnderbouwing(concept.rustOp, rustOp));
  const inrichtingVeranderd =
    besluit === undefined &&
    aanbieding !== undefined &&
    !isZelfdeOndertekening(aanbieding.ondertekening, ondertekening);
  return {
    buitenDeRoute: beoordeling.buitenDeRoute.length > 0,
    beoordeling: beoordeling.antwoorden,
    voorstel,
    kanNietBehandelen,
    rustOp,
    berekening: metBedrag && laatste !== undefined && !laatste.verouderd ? laatste.berekening : null,
    draagkrachtNu: metBedrag ? (laatste?.draagkrachtNu ?? null) : null,
    ondertekening,
    concept,
    veranderd,
    inrichtingVeranderd,
    stand: standVanBesluit({
      versie: concept?.versie ?? 0,
      aangeboden: aanbieding !== undefined && !veranderd && !inrichtingVeranderd,
      teruggestuurd: terugsturing !== undefined,
      vastgesteld: besluit !== undefined,
      bekendgemaakt: bekendmaking !== undefined,
    }),
    ooitAangeboden,
    terugsturing,
    besluit,
    bekendmaking,
    voorbereiders,
  };
}

const naamVanGemeente = (gemeente: GemeenteId): string => gemeente.charAt(0).toUpperCase() + gemeente.slice(1);

/** De brief zoals ze is vastgesteld, of zoals ze met dit concept wordt; null zonder concept, of als het niet meer past bij wat er nu ligt. */
export function tekstVan(
  { concept, veranderd, berekening, kanNietBehandelen, ondertekening, besluit }: Besluitoverzicht,
  aanvraag: Pick<Inkomensaanvraag, 'datumVanOntvangst'>,
  gemeente: GemeenteId,
): Besluittekst | VastgesteldBesluit | null {
  if (besluit !== undefined) return besluit;
  if (concept === undefined || veranderd) return null;
  return schrijfBesluit({
    gemeente: naamVanGemeente(gemeente),
    aanvraagdatum: aanvraag.datumVanOntvangst,
    kern: concept.kern,
    keuzes: concept.keuzes,
    berekening,
    kanNietBehandelen,
    ondertekening,
  });
}

/**
 * Een afwijzing die rust op een inkomen of vermogen dat de gemeente zelf vastlegde: de inwoner krijgt dan eerst gelegenheid te reageren (R-063; B-007
 * art. 4:7). Het systeem houdt niets tegen; een mens beoordeelt of het feit van de opgave van de inwoner afwijkt.
 */
export async function eerstLatenReageren(
  opslag: Inkomenswerkopslag,
  aanvraag: Pick<Inkomensaanvraag, 'id' | 'datumVanOntvangst'>,
  { voorstel, concept, besluit }: Pick<Besluitoverzicht, 'voorstel' | 'concept' | 'besluit'>,
  vandaag: Kalenderdatum,
): Promise<boolean> {
  if (besluit !== undefined || voorstel.soort !== 'afwijzing' || concept?.keuzes.nietBehandelen === true) return false;
  const feiten = await opslag.feiten(aanvraag.id);
  const { inkomen, vermogen } = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag);
  return feiten.some(
    (f) =>
      f.herkomst === 'medewerker' && (f.volgnummer === inkomen?.volgnummer || f.volgnummer === vermogen?.volgnummer),
  );
}
