import { isAangevuldNa, type NietBehandelen, nietBehandelenOp } from '../../afwijzen/domain/aanvulling.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { isGestopt, isOpHuidigAanbod } from '../../berichtenverkeer/domain/aanbod.js';
import { geldendeAanvulling } from '../domain/aanvulvraag.js';
import { LEGE_BEOORDELING, type NaamVanDeel, ontbreektInBeoordeling } from '../domain/beoordeling.js';
import {
  type Besluitdeel,
  type Besluitstand,
  isOpHuidigeOndertekening,
  type Soortbesluit,
  standVanBesluit,
  type VasteTekst,
  vasteTekst,
} from '../domain/besluit.js';
import { magZonderVolledigeBeoordeling } from '../domain/afwijzing.js';
import type { Berichtgebrek } from '../domain/aanbiedertoewijzing.js';
import type { Toetsvraag } from '../domain/verwijzingstoets.js';
import { JeugdinvoerGeweigerd } from './eigen-aanvraag.js';
import type {
  AanbiedingMetUitkomst,
  Beoordelingsrij,
  Besluitstukken,
  Jeugdweg,
  Jeugdwerkopslag,
  Jeugdzaak,
  Terugsturing,
} from './jeugdwerkopslag.js';

// R-043 Wat er over een besluit is vastgelegd, voor de consulent en de jeugdbesluitvormer (docs/context/jeugd/regels.md).

export const JEUGDBESLUIT = 'jeugdbesluit';

/** Er mist iets in het besluit, de beoordeling of het bericht voor de aanbieder: 422 met precies wat (V-J12, V-J16). */
export class JeugdbesluitOnvolledig extends JeugdinvoerGeweigerd {
  constructor(readonly ontbreekt: readonly (Besluitdeel | NaamVanDeel | Berichtgebrek | Toetsvraag)[]) {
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
  /** De laatste aanbieding geldt niet meer, omdat er daarna nog een gevraagd stuk binnenkwam (R-094): de jeugdbesluitvormer zag het niet. */
  readonly aanvullingOntvangen: boolean;
  /** Aangeboden was om de aanvraag niet te behandelen, en dat kan niet meer: alles is er, of de vier weken zijn voorbij (R-094). */
  readonly nietBehandelenVoorbij: boolean;
  /** Of de gemeente vandaag kan besluiten de aanvraag niet te behandelen; null als dat niet kan. */
  readonly nietBehandelen: NietBehandelen | null;
  /**
   * Waarom de jeugdbesluitvormer de laatste aanbieding terugstuurde, of null. Dat geldt tot er opnieuw is aangeboden, dus ook als de
   * consulent intussen een nieuwe versie opsloeg.
   */
  readonly teruggestuurd: Terugsturing | null;
  /** De laatste versie van de beoordeling. */
  readonly beoordeling: Beoordelingsrij | undefined;
  /** Wat er nog in de beoordeling moet (V-J12); leeg na een verwijzing, want daar is de toets van R-113, en als ze onvolledig mag zijn: het gezin werkt niet mee (R-093), of de aanvraag wordt niet behandeld (R-094). */
  readonly beoordelingOntbreekt: readonly NaamVanDeel[];
}

const isZelfdeProduct = (a: AanbiedingMetUitkomst): boolean => isOpHuidigAanbod(a.aanbod, a.huidigAanbod);
const stopt = (a: AanbiedingMetUitkomst): boolean => isGestopt(a.laatsteDag, a.ingangsdatum);

const GEEN_CONCEPT: Soortbesluit = { uitkomst: 'toekenning', afwijzing: null };
const magBeoordelingOntbreken = ({ uitkomst, afwijzing }: Soortbesluit): boolean =>
  uitkomst === 'niet behandelen' || magZonderVolledigeBeoordeling(afwijzing);

/** Alles wat over het besluit is vastgelegd, en de stand die daaruit volgt op deze dag. */
export async function leesBesluit(
  opslag: Pick<Jeugdwerkopslag, 'besluitstukken' | 'laatsteBeoordeling' | 'ondertekening' | 'artikelVerordening'>,
  { id, weg, aanvulling: laatsteAanvulling }: Pick<Jeugdzaak, 'id' | 'weg' | 'aanvulling'>,
  vandaag: Kalenderdatum,
): Promise<Besluitoverzicht> {
  const stukken = await opslag.besluitstukken(id);
  const beoordeling = await opslag.laatsteBeoordeling(id);
  const versie = stukken.laatste?.versie ?? 0;
  const ondertekening = await opslag.ondertekening();
  const artikel = await opslag.artikelVerordening();
  const opHuidigeInrichting = (a: AanbiedingMetUitkomst): boolean =>
    isOpHuidigeOndertekening(a.ondertekening, ondertekening) &&
    (a.artikelVerordening === null || a.artikelVerordening === artikel);
  const vanNu = stukken.aanbiedingen.filter((a) => a.concept === versie && a.beoordeling === beoordeling?.versie);
  const laatsteAanbieding = stukken.aanbiedingen.at(-1);
  const terug = laatsteAanbieding?.teruggestuurd ?? null;
  const aanvulling = geldendeAanvulling(laatsteAanvulling);
  const nietBehandelen = nietBehandelenOp(aanvulling, vandaag);
  const concept = stukken.laatste?.inhoud ?? GEEN_CONCEPT;
  const nietMeerTeBehandelen = concept.uitkomst === 'niet behandelen' && nietBehandelen === null;
  const aangevuld = (a: AanbiedingMetUitkomst): boolean => isAangevuldNa(aanvulling?.ontvangen ?? [], a.tijdstip);
  const stand = standVanBesluit({
    versie,
    aangeboden:
      !nietMeerTeBehandelen &&
      vanNu.some((a) => !aangevuld(a) && !stopt(a) && isZelfdeProduct(a) && opHuidigeInrichting(a)),
    teruggestuurd: vanNu.some((a) => a.teruggestuurd !== null),
    vastgesteld: stukken.vastgesteld !== undefined,
    bekendgemaakt: stukken.bekendmaking !== undefined,
    ingetrokken: stukken.intrekking !== undefined,
    einde: stukken.einde,
  });
  /** De laatste aanbieding, als die er is en niet is teruggestuurd, maar niet meer geldt. */
  const vervallen = stand === 'concept' && terug === null ? laatsteAanbieding : undefined;
  return {
    stukken,
    beoordeling,
    beoordelingOntbreekt:
      weg === 'verwijzing' || magBeoordelingOntbreken(concept)
        ? []
        : ontbreektInBeoordeling(beoordeling?.beoordeling ?? LEGE_BEOORDELING),
    stand,
    eerderAangeboden: vanNu.length > 0,
    teruggestuurd: stand === 'concept' || stand === 'teruggestuurd' ? terug : null,
    productBeeindigd: vervallen !== undefined && stopt(vervallen),
    aanbodVeranderd: vervallen !== undefined && !isZelfdeProduct(vervallen),
    inrichtingVeranderd: vervallen !== undefined && !opHuidigeInrichting(vervallen),
    aanvullingOntvangen: vervallen !== undefined && aangevuld(vervallen),
    nietBehandelenVoorbij: vervallen !== undefined && nietMeerTeBehandelen,
    nietBehandelen,
  };
}

/** Waarom er aan het besluit niets meer verandert, of null zolang het nog kan. */
export const redenNietMeerTeWijzigen = (stand: Besluitstand): string | null => {
  if (stand === 'bekendgemaakt') return 'al bekendgemaakt';
  if (stand === 'ingetrokken' || stand === 'doorgestuurd') return stand;
  if (stand === 'gesloten') return 'zaak gesloten';
  return stand === 'vastgesteld, nog te versturen' ? 'al vastgesteld' : null;
};

/** Hetzelfde voor wie verder niets over het besluit hoeft te weten. */
export async function waaromVast(
  opslag: Pick<Jeugdwerkopslag, 'besluitstukken'>,
  aanvraag: string,
): Promise<string | null> {
  const { vastgesteld, bekendmaking, intrekking, einde } = await opslag.besluitstukken(aanvraag);
  if (intrekking !== undefined) return redenNietMeerTeWijzigen('ingetrokken');
  if (einde !== null) return redenNietMeerTeWijzigen(einde);
  if (bekendmaking !== undefined) return redenNietMeerTeWijzigen('bekendgemaakt');
  return vastgesteld === undefined ? null : redenNietMeerTeWijzigen('vastgesteld, nog te versturen');
}

export const vasteTekstVan = async (
  opslag: Pick<Jeugdwerkopslag, 'ondertekening' | 'artikelVerordening'>,
  gemeente: GemeenteId,
  /** Het laatste concept, of null zolang dat er niet is. */
  concept: Soortbesluit | null,
  weg: Jeugdweg,
): Promise<VasteTekst> =>
  vasteTekst({
    gemeente: naamVanGemeente(gemeente),
    ...(await opslag.ondertekening()),
    concept,
    artikelVerordening: await opslag.artikelVerordening(),
    naVerwijzing: weg === 'verwijzing',
  });
