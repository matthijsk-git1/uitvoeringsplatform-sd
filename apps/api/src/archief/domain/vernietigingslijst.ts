import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type BewaringVanZaak, GEEN_CATEGORIE } from './bewaartermijn.js';

// R-035 De vernietigingslijst en de controle (docs/context/archief/regels.md).
// - B-022, Archiefwet 2026 art. 5.3: vernietigen als de bewaartermijn voorbij is.
// - B-001, Wmo 2015 art. 5.3.4 lid 1 en B-052, 8.1.1: langer bewaren als dat redelijkerwijs nodig is.
// - Wie controleert, de uitzondering met reden en einddatum, en wanneer een akkoord vervalt: eigen productregel [P]
//   (ST5 in docs/ontwerp/plan-stap-10.md). ADR-0041, optie 1A: de lijst wordt afgeleid, een oordeel verandert niet
//   meer en het laatste oordeel telt; "het akkoord vervalt" is een vergelijking, geen handeling.

/** De langste reden bij een uitzondering, in tekens [P]. */
export const LANGSTE_REDEN = 500;

/** Een oordeel van de teamleider over een zaak op de lijst, zoals het is vastgelegd. */
export interface Vernietigingsoordeel {
  /** Oplopend per oordeel; het hoogste is het laatste. */
  readonly volgnummer: number;
  readonly oordeel: 'akkoord' | 'uitzondering';
  /** De dag van het oordeel, in Nederlandse tijd. */
  readonly dag: Kalenderdatum;
  /** Intern ID van de teamleider. */
  readonly door: string;
  /** De laatste wijziging van de zaak toen het oordeel viel. */
  readonly laatsteWijziging: Kalenderdatum;
  /** Alleen bij een uitzondering: tot en met deze dag staat de zaak niet op de lijst. */
  readonly einddatum: Kalenderdatum | null;
}

/** De stand van de controle van een zaak die op de lijst staat. */
export type StandVanDeControle = 'wacht op controle' | 'akkoord';

/** Waarom een zaak niet op de lijst staat. */
export type NietOpDeLijst = 'geen categorie' | 'termijn loopt nog' | 'toekenning loopt nog' | 'uitgezonderd';

export type PlaatsOpDeLijst =
  | { readonly opDeLijst: true; readonly stand: StandVanDeControle; readonly akkoord: Vernietigingsoordeel | null }
  | { readonly opDeLijst: false; readonly reden: NietOpDeLijst };

/** Het laatste oordeel dat op de peildatum al bestond (ADR-0015), of null. */
export function laatsteOordeel<T extends Pick<Vernietigingsoordeel, 'volgnummer' | 'dag'>>(
  oordelen: readonly T[],
  peildatum: Kalenderdatum,
): T | null {
  let laatste: T | null = null;
  for (const oordeel of oordelen) {
    if (oordeel.dag > peildatum) continue;
    if (laatste === null || oordeel.volgnummer > laatste.volgnummer) laatste = oordeel;
  }
  return laatste;
}

/** De uitzondering die op de peildatum geldt: het laatste oordeel, tot en met haar einddatum. Anders null. */
export function geldendeUitzondering(
  oordelen: readonly Vernietigingsoordeel[],
  peildatum: Kalenderdatum,
): (Vernietigingsoordeel & { readonly einddatum: Kalenderdatum }) | null {
  const oordeel = laatsteOordeel(oordelen, peildatum);
  if (oordeel?.oordeel !== 'uitzondering' || oordeel.einddatum === null || peildatum > oordeel.einddatum) return null;
  return { ...oordeel, einddatum: oordeel.einddatum };
}

/**
 * R-035: een zaak staat op de vernietigingslijst als ze een categorie heeft, de vroegste dag van vernietigen vóór de
 * peildatum ligt, de toekenning voorbij is, en ze niet is uitgezonderd. Op de vroegste dag zelf nog niet; de dag erna
 * wel. Een uitzondering geldt tot en met haar einddatum; daarna staat de zaak er weer, zonder akkoord. Een akkoord
 * geldt voor de zaak zoals ze toen was: is de laatste wijziging sindsdien een andere, dan is het vervallen. Een akkoord
 * van tijdens de toekenning telt nooit, ook niet als ze voorbij is: het einde is geen wijziging (GC-252).
 */
export function plaatsOpDeLijst(
  bewaring: BewaringVanZaak | typeof GEEN_CATEGORIE,
  /** Tot en met wanneer de voorziening is toegekend (AUD-085), of null als dat niet vastligt: dan oordeelt de teamleider [P]. */
  toegekendTot: Kalenderdatum | null,
  oordelen: readonly Vernietigingsoordeel[],
  peildatum: Kalenderdatum,
): PlaatsOpDeLijst {
  if (bewaring === GEEN_CATEGORIE) return { opDeLijst: false, reden: 'geen categorie' };
  if (bewaring.vroegsteDagVanVernietigen >= peildatum) return { opDeLijst: false, reden: 'termijn loopt nog' };
  if (toegekendTot !== null && toegekendTot >= peildatum) return { opDeLijst: false, reden: 'toekenning loopt nog' };
  if (geldendeUitzondering(oordelen, peildatum) !== null) return { opDeLijst: false, reden: 'uitgezonderd' };
  const oordeel = laatsteOordeel(oordelen, peildatum);
  const tijdensDeToekenning = oordeel !== null && toegekendTot !== null && oordeel.dag <= toegekendTot;
  if (
    oordeel?.oordeel === 'akkoord' &&
    !tijdensDeToekenning &&
    oordeel.laatsteWijziging === bewaring.laatsteWijziging
  ) {
    return { opDeLijst: true, stand: 'akkoord', akkoord: oordeel };
  }
  return { opDeLijst: true, stand: 'wacht op controle', akkoord: null };
}

export type Uitzonderingsfout =
  'reden ontbreekt' | 'reden te lang' | 'einddatum ontbreekt' | 'einddatum niet in de toekomst';

/**
 * R-035: uitzonderen vraagt een reden en een einddatum in de toekomst: na de dag van het oordeel. Geeft de eerste
 * fout, of null.
 */
export function toetsUitzondering(
  reden: string | null | undefined,
  einddatum: Kalenderdatum | null | undefined,
  vandaag: Kalenderdatum,
): Uitzonderingsfout | null {
  if (reden === null || reden === undefined || reden.trim() === '') return 'reden ontbreekt';
  if (reden.length > LANGSTE_REDEN) return 'reden te lang';
  if (einddatum === null || einddatum === undefined) return 'einddatum ontbreekt';
  if (einddatum <= vandaag) return 'einddatum niet in de toekomst';
  return null;
}
