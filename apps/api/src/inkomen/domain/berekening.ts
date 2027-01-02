import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Centen, centen } from './centen.js';
import { nogOver } from './draagkrachtperiode.js';
import {
  type Huishouden,
  kiesParameters,
  type Parameternaam,
  type Parameterrij,
  type Parameterset,
  vermogensgrensIn,
} from './parameters.js';
import {
  type Bijstandsuitkomst,
  type Draagkrachtinvoer,
  type Draagkrachtuitkomst,
  type Drempelinvoer,
  type Drempeluitkomst,
  naamVan,
  type Rekenversie,
  regelsVoor,
} from './rekenregels.js';
import { REKENREGELS_2027_GEHUWDEN_UITGAVE_1 } from './rekenregels-2027-gehuwden-uitgave-1.js';
import { REKENREGELS_2027_UITGAVE_1 } from './rekenregels-2027-uitgave-1.js';

// R-065, R-066 en R-067 De berekening: invoer, gebruikte parameterrijen, versie van de regels, stappen en uitkomst (docs/context/inkomen/regels.md;
// ADR-0048, optie 4A).
// - B-007 art. 3:46 [F]: een besluit rust op een deugdelijke motivering, en de berekening is daar een deel van.
// - Opnieuw uitvoeren geeft hetzelfde bedrag, ook als er nieuwe parameters of regels zijn: eigen productregel [P] (O2).

/** Elke versie die er is geweest. Een versie gaat er pas uit als geen berekening haar meer gebruikt. */
export const REKENREGELS: readonly Rekenversie[] = [
  REKENREGELS_2027_UITGAVE_1,
  REKENREGELS_2027_GEHUWDEN_UITGAVE_1,
];

/** De vastgestelde draagkracht voor één periode. */
export interface Draagkrachtberekening extends Draagkrachtuitkomst {
  readonly regels: string;
  readonly invoer: Draagkrachtinvoer;
  readonly parameters: Parameterset;
}

/** Waarom er niet te rekenen is. De oude waarde telt dan niet door (V-I19). */
export type NietTeRekenen =
  | { readonly soort: 'parameters ontbreken'; readonly dag: Kalenderdatum; readonly namen: readonly Parameternaam[] }
  | { readonly soort: 'eigen drempelbedrag te hoog'; readonly dag: Kalenderdatum }
  | { readonly soort: 'geen rekenregels'; readonly dag: Kalenderdatum };

export type Draagkrachtpoging =
  | { readonly soort: 'berekend'; readonly berekening: Draagkrachtberekening }
  /** De inwoner zag een hogere grens dan nu geldt: "nee" zegt dan niet genoeg (ADR-0047, aanvulling 2026-12-26). */
  | { readonly soort: 'vermogen opnieuw vragen'; readonly grens: Centen }
  | NietTeRekenen;

/** Rekent de draagkracht uit met wat gold op de eerste dag van de maand van aanvraag. */
export function berekenDraagkracht(
  invoer: Draagkrachtinvoer,
  aangevraagdOp: Kalenderdatum,
  rijen: readonly Parameterrij[],
  versies: readonly Rekenversie[] = REKENREGELS,
  huishouden: Huishouden = 'alleenstaande',
): Draagkrachtpoging {
  const basis = basisVoor(aangevraagdOp, rijen, versies, huishouden);
  if (basis.soort !== 'basis') return basis;
  const grens = centen(vermogensgrensIn(basis.parameters).waarde);
  if (!invoer.vermogen.bovenDeGrens && invoer.vermogen.getoondeGrens > grens) {
    return { soort: 'vermogen opnieuw vragen', grens };
  }
  return { soort: 'berekend', berekening: uitvoeren(basis.regels, invoer, basis.parameters) };
}

/** Of de gemeente kan weigeren omdat de kosten te laag zijn (R-066). Het systeem weigert nooit zelf. */
export function toetsDrempel(
  invoer: Drempelinvoer,
  aangevraagdOp: Kalenderdatum,
  rijen: readonly Parameterrij[],
  versies: readonly Rekenversie[] = REKENREGELS,
): { readonly soort: 'getoetst'; readonly drempel: Drempeluitkomst } | NietTeRekenen {
  const basis = basisVoor(aangevraagdOp, rijen, versies);
  if (basis.soort !== 'basis') return basis;
  return { soort: 'getoetst', drempel: basis.regels.drempel(invoer, basis.parameters) };
}

function basisVoor(
  aangevraagdOp: Kalenderdatum,
  rijen: readonly Parameterrij[],
  versies: readonly Rekenversie[],
  huishouden: Huishouden = 'alleenstaande',
): { readonly soort: 'basis'; readonly regels: Rekenversie; readonly parameters: Parameterset } | NietTeRekenen {
  const keuze = kiesParameters(rijen, aangevraagdOp, huishouden);
  const regels = regelsVoor(versies, keuze.dag, huishouden);
  if (regels === null) return { soort: 'geen rekenregels', dag: keuze.dag };
  if (keuze.soort === 'ontbreekt') return { soort: 'parameters ontbreken', dag: keuze.dag, namen: keuze.namen };
  if (keuze.soort === 'eigen drempelbedrag te hoog') return keuze;
  return { soort: 'basis', regels, parameters: keuze.parameters };
}

/**
 * Voert een bewaarde berekening opnieuw uit, met haar eigen regels en parameterrijen. Ook een terugvordering rekent zo: anders vermengt het
 * verschil twee oorzaken (R-070).
 */
export function opnieuwUitvoeren(
  bewaard: Pick<Draagkrachtberekening, 'regels' | 'invoer' | 'parameters'>,
  versies: readonly Rekenversie[] = REKENREGELS,
): Draagkrachtberekening {
  return uitvoeren(regelsMetNaam(bewaard.regels, versies), bewaard.invoer, bewaard.parameters);
}

/** De bijstand bij één aanvraag: de noodzakelijke kosten min wat er van de draagkracht nog over is. */
export function berekenBijstand(
  noodzakelijkeKosten: Centen,
  draagkracht: Pick<Draagkrachtberekening, 'regels' | 'draagkracht'>,
  eerderVerbruikt: readonly Centen[],
  versies: readonly Rekenversie[] = REKENREGELS,
): Bijstandsuitkomst & { readonly draagkrachtNogOver: Centen } {
  const draagkrachtNogOver = nogOver(draagkracht.draagkracht, eerderVerbruikt);
  const regels = regelsMetNaam(draagkracht.regels, versies);
  return { draagkrachtNogOver, ...regels.bijstand({ noodzakelijkeKosten, draagkrachtNogOver }) };
}

/** De regels die bij een bewaarde berekening staan; bestaan ze niet meer, dan is dat een fout. */
export function regelsMetNaam(naam: string, versies: readonly Rekenversie[] = REKENREGELS): Rekenversie {
  const regels = versies.find((v) => naamVan(v) === naam);
  if (regels === undefined) throw new Error(`Onbekende rekenregels: ${JSON.stringify(naam)}`);
  return regels;
}

function uitvoeren(regels: Rekenversie, invoer: Draagkrachtinvoer, parameters: Parameterset): Draagkrachtberekening {
  return { regels: naamVan(regels), invoer, parameters, ...regels.draagkracht(invoer, parameters) };
}
