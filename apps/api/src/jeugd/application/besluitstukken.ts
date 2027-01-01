import type { Afwijzingskeuze } from '../../afwijzen/domain/gronden.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { isGestopt, isOpHuidigAanbod } from '../../berichtenverkeer/domain/aanbod.js';
import { LEGE_BEOORDELING, type NaamVanDeel, ontbreektInBeoordeling } from '../domain/beoordeling.js';
import {
  type Besluitdeel,
  type Besluitstand,
  isOpHuidigeOndertekening,
  standVanBesluit,
  type VasteTekst,
  vasteTekst,
} from '../domain/besluit.js';
import { magZonderVolledigeBeoordeling } from '../domain/afwijzing.js';
import type { Berichtgebrek } from '../domain/aanbiedertoewijzing.js';
import { JeugdinvoerGeweigerd } from './eigen-aanvraag.js';
import type {
  AanbiedingMetUitkomst,
  Beoordelingsrij,
  Besluitstukken,
  Jeugdwerkopslag,
  Terugsturing,
} from './jeugdwerkopslag.js';

// R-043 Wat er over een besluit is vastgelegd, voor de consulent en de jeugdbesluitvormer (docs/context/jeugd/regels.md).

export const JEUGDBESLUIT = 'jeugdbesluit';

/** Er mist iets in het besluit, de beoordeling of het bericht voor de aanbieder: 422 met precies wat (V-J12, V-J16). */
export class JeugdbesluitOnvolledig extends JeugdinvoerGeweigerd {
  constructor(readonly ontbreekt: readonly (Besluitdeel | NaamVanDeel | Berichtgebrek)[]) {
    super('onvolledig');
    this.name = 'JeugdbesluitOnvolledig';
  }
}

export const naamVanGemeente = (gemeente: GemeenteId): string => gemeente.charAt(0).toUpperCase() + gemeente.slice(1);

export interface Besluitoverzicht {
  readonly stukken: Besluitstukken;
  readonly stand: Besluitstand;
  /** Deze versie van het concept is met deze beoordeling al eens aangeboden, ook als die aanbieding niet meer geldt. */
  readonly eerderAangeboden: boolean;
  /**
   * De laatste aanbieding geldt niet meer, omdat de gemeente daarna de ondertekening wijzigde, of het artikel uit de verordening waarop de
   * afwijzing steunt (R-093). De consulent biedt opnieuw aan; hij kan
   * niet weten dat het nodig is, dus is het ook een taak.
   */
  readonly inrichtingVeranderd: boolean;
  /** De laatste aanbieding geldt niet meer, omdat de gemeente daarna het product van de aanbieder wijzigde (ADR-0052, aanvulling 2026-12-28). */
  readonly aanbodVeranderd: boolean;
  /**
   * De laatste aanbieding geldt niet meer, omdat de hulp ingaat als de aanbieder of het product al is gestopt (AUD-071). De consulent
   * kiest een andere aanbieder of een eerdere ingangsdatum.
   */
  readonly productBeeindigd: boolean;
  /**
   * Waarom de jeugdbesluitvormer de laatste aanbieding terugstuurde, of null. Dat geldt tot er opnieuw is aangeboden, dus ook als de
   * consulent intussen een nieuwe versie opsloeg.
   */
  readonly teruggestuurd: Terugsturing | null;
  /** De laatste versie van de beoordeling. */
  readonly beoordeling: Beoordelingsrij | undefined;
  /** Wat er nog in de beoordeling moet (V-J12); leeg als de beoordeling onvolledig mag zijn, omdat het gezin niet meewerkt (R-093). */
  readonly beoordelingOntbreekt: readonly NaamVanDeel[];
}

const isZelfdeProduct = (a: AanbiedingMetUitkomst): boolean => isOpHuidigAanbod(a.aanbod, a.huidigAanbod);
const stopt = (a: AanbiedingMetUitkomst): boolean => isGestopt(a.laatsteDag, a.ingangsdatum);

/** Alles wat over het besluit is vastgelegd, en de stand die daaruit volgt. */
export async function leesBesluit(
  opslag: Pick<Jeugdwerkopslag, 'besluitstukken' | 'laatsteBeoordeling' | 'ondertekening' | 'artikelVerordening'>,
  aanvraag: string,
): Promise<Besluitoverzicht> {
  const stukken = await opslag.besluitstukken(aanvraag);
  const beoordeling = await opslag.laatsteBeoordeling(aanvraag);
  const versie = stukken.laatste?.versie ?? 0;
  const ondertekening = await opslag.ondertekening();
  const artikel = await opslag.artikelVerordening();
  const opHuidigeInrichting = (a: AanbiedingMetUitkomst): boolean =>
    isOpHuidigeOndertekening(a.ondertekening, ondertekening) &&
    (a.artikelVerordening === null || a.artikelVerordening === artikel);
  const vanNu = stukken.aanbiedingen.filter((a) => a.concept === versie && a.beoordeling === beoordeling?.versie);
  const laatsteAanbieding = stukken.aanbiedingen.at(-1);
  const terug = laatsteAanbieding?.teruggestuurd ?? null;
  const stand = standVanBesluit({
    versie,
    aangeboden: vanNu.some((a) => !stopt(a) && isZelfdeProduct(a) && opHuidigeInrichting(a)),
    teruggestuurd: vanNu.some((a) => a.teruggestuurd !== null),
    vastgesteld: stukken.vastgesteld !== undefined,
    bekendgemaakt: stukken.bekendmaking !== undefined,
    ingetrokken: stukken.intrekking !== undefined,
  });
  return {
    stukken,
    beoordeling,
    beoordelingOntbreekt: magZonderVolledigeBeoordeling(stukken.laatste?.inhoud.afwijzing ?? null)
      ? []
      : ontbreektInBeoordeling(beoordeling?.beoordeling ?? LEGE_BEOORDELING),
    stand,
    eerderAangeboden: vanNu.length > 0,
    teruggestuurd: stand === 'concept' || stand === 'teruggestuurd' ? terug : null,
    productBeeindigd:
      stand === 'concept' && terug === null && laatsteAanbieding !== undefined && stopt(laatsteAanbieding),
    aanbodVeranderd:
      stand === 'concept' && terug === null && laatsteAanbieding !== undefined && !isZelfdeProduct(laatsteAanbieding),
    inrichtingVeranderd:
      stand === 'concept' &&
      terug === null &&
      laatsteAanbieding !== undefined &&
      !opHuidigeInrichting(laatsteAanbieding),
  };
}

/** Waarom er aan het besluit niets meer verandert, of null zolang het nog kan. */
export const redenNietMeerTeWijzigen = (stand: Besluitstand): string | null => {
  if (stand === 'bekendgemaakt') return 'al bekendgemaakt';
  if (stand === 'ingetrokken') return 'ingetrokken';
  return stand === 'vastgesteld, nog te versturen' ? 'al vastgesteld' : null;
};

export const vasteTekstVan = async (
  opslag: Pick<Jeugdwerkopslag, 'ondertekening' | 'artikelVerordening'>,
  gemeente: GemeenteId,
  /** Van het laatste concept, of null bij een toekenning. */
  afwijzing: Afwijzingskeuze | null,
): Promise<VasteTekst> =>
  vasteTekst({
    gemeente: naamVanGemeente(gemeente),
    ...(await opslag.ondertekening()),
    afwijzing,
    artikelVerordening: await opslag.artikelVerordening(),
  });
