import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  berekenBijstand,
  berekenDraagkracht,
  type Draagkrachtpoging,
  opnieuwUitvoeren,
  REKENREGELS,
  regelsMetNaam,
} from './berekening.js';
import type { Centen } from './centen.js';
import { type Draagkrachtperiode, nieuwePeriode } from './draagkrachtperiode.js';
import type { Parameterrij, Parameterset } from './parameters.js';
import type {
  Bijstandsuitkomst,
  Draagkrachtinvoer,
  Draagkrachtuitkomst,
  Drempeluitkomst,
  Rekenregels,
} from './rekenregels.js';

// R-065, R-066 en R-067 De hele berekening bij één aanvraag: de draagkracht, wat er van over is, de drempel en het bedrag
// (docs/context/inkomen/regels.md; ADR-0048).
// - Verbruik voor andere bijzondere kosten kent het systeem niet; de consulent geeft het op, met waar het uit blijkt [P] (U4).
// - Naar eerdere kosten vraagt hij alleen als de drempel daarom vraagt [P] (J8; B-020 art. 5 lid 1 onder c [F]).
// - Een draagkrachtperiode begint pas te bestaan met een besluit (stap I6). Tot dan opent elke aanvraag haar eigen periode.

/** Een bedrag dat de consulent opgeeft, met waar het uit blijkt. Beide nooit in een log of in de audit (R-072). */
export interface OpgegevenBedrag {
  readonly bedrag: Centen;
  readonly herkomst: string;
}

export interface Bijstandsinvoer extends Draagkrachtinvoer {
  readonly noodzakelijkeKosten: Centen;
  /** Andere bijzondere kosten die in deze periode al uit de draagkracht zijn betaald. */
  readonly andereKosten: readonly OpgegevenBedrag[];
  /** De noodzakelijke kosten van de twaalf maanden tot de aanvraag; null zolang er niet naar is gevraagd (R-066). */
  readonly eerdereKosten: OpgegevenBedrag | null;
}

export interface Bijstandsberekening extends Draagkrachtuitkomst, Bijstandsuitkomst {
  readonly regels: string;
  readonly invoer: Bijstandsinvoer;
  readonly parameters: Parameterset;
  readonly periode: Draagkrachtperiode;
  readonly draagkrachtNogOver: Centen;
  readonly drempel: Drempeluitkomst;
}

export type Berekeningspoging =
  | { readonly soort: 'berekend'; readonly berekening: Bijstandsberekening }
  | Exclude<Draagkrachtpoging, { readonly soort: 'berekend' }>;

/** Rekent met wat gold op de eerste dag van de maand van aanvraag. */
export function berekenAanvraag(
  invoer: Bijstandsinvoer,
  aangevraagdOp: Kalenderdatum,
  rijen: readonly Parameterrij[],
  versies: readonly Rekenregels[] = REKENREGELS,
): Berekeningspoging {
  const { maandinkomen, vermogen } = invoer;
  const poging = berekenDraagkracht({ maandinkomen, vermogen }, aangevraagdOp, rijen, versies);
  if (poging.soort !== 'berekend') return poging;
  const { regels, parameters } = poging.berekening;
  return { soort: 'berekend', berekening: rekenNa({ regels, parameters, invoer }, aangevraagdOp, versies) };
}

/** Voert een bewaarde berekening opnieuw uit, met haar eigen regels, invoer en parameterrijen (V-I7). */
export function rekenNa(
  { regels, parameters, invoer }: Pick<Bijstandsberekening, 'regels' | 'parameters' | 'invoer'>,
  aangevraagdOp: Kalenderdatum,
  versies: readonly Rekenregels[] = REKENREGELS,
): Bijstandsberekening {
  const { maandinkomen, vermogen, noodzakelijkeKosten, andereKosten, eerdereKosten } = invoer;
  const { stappen, draagkracht } = opnieuwUitvoeren(
    { regels, parameters, invoer: { maandinkomen, vermogen } },
    versies,
  );
  return {
    regels,
    invoer,
    parameters,
    periode: nieuwePeriode(aangevraagdOp, parameters.draagkrachtperiode.waarde),
    stappen,
    draagkracht,
    ...berekenBijstand(
      noodzakelijkeKosten,
      { regels, draagkracht },
      andereKosten.map((k) => k.bedrag),
      versies,
    ),
    drempel: regelsMetNaam(regels, versies).drempel(
      { noodzakelijkeKosten, eerdereKosten: eerdereKosten?.bedrag ?? null },
      parameters,
    ),
  };
}

/**
 * Of twee berekeningen in alles hetzelfde zijn: invoer, regels, parameterrijen, stappen en uitkomst. Een correctie van een parameter telt ook als het
 * bedrag gelijk bleef: het besluit rust dan op een andere rij (ADR-0048).
 */
export function isGelijk(a: Bijstandsberekening, b: Bijstandsberekening): boolean {
  return alsTekst(a) === alsTekst(b);
}

function alsTekst(berekening: Bijstandsberekening): string {
  const parameters = Object.values(berekening.parameters).flatMap((rij) => (rij === null ? [] : [rij.id]));
  return JSON.stringify({ ...berekening, parameters: parameters.sort() }, (_sleutel, waarde: unknown) =>
    typeof waarde === 'object' && waarde !== null && !Array.isArray(waarde)
      ? Object.fromEntries(Object.entries(waarde).sort(([x], [y]) => (x < y ? -1 : 1)))
      : waarde,
  );
}

/** [P] Een grens tegen misbruik. */
export const MAX_HERKOMST = 500;

export type Berekeningsfout =
  'bedrag zonder herkomst' | 'herkomst te lang' | 'eerdere kosten nodig' | 'eerdere kosten niet nodig';

/** Waarom wat de consulent opgaf niet klopt, of null. `berekening` is die met deze invoer. */
export function berekeningsfout(berekening: Bijstandsberekening, aangevraagdOp: Kalenderdatum): Berekeningsfout | null {
  const { invoer, drempel } = berekening;
  const opgegeven = [...invoer.andereKosten, ...(invoer.eerdereKosten === null ? [] : [invoer.eerdereKosten])];
  if (opgegeven.some((o) => o.herkomst.trim() === '')) return 'bedrag zonder herkomst';
  if (opgegeven.some((o) => o.herkomst.length > MAX_HERKOMST)) return 'herkomst te lang';
  if (drempel.uitkomst === 'eerdere kosten nodig') return 'eerdere kosten nodig';
  if (invoer.eerdereKosten === null) return null;
  const zonder = rekenNa({ ...berekening, invoer: { ...invoer, eerdereKosten: null } }, aangevraagdOp);
  return zonder.drempel.uitkomst === 'eerdere kosten nodig' ? null : 'eerdere kosten niet nodig';
}
