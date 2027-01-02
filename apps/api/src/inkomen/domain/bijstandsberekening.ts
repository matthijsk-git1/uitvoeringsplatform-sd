import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  berekenBijstand,
  berekenDraagkracht,
  type Draagkrachtpoging,
  opnieuwUitvoeren,
  REKENREGELS,
  regelsMetNaam,
} from './berekening.js';
import { type Centen, centen } from './centen.js';
import {
  type Draagkrachtperiode,
  geldendeDraagkracht,
  type LopendeDraagkracht,
  lopendeDraagkracht,
  lopendePeriode,
  nieuwePeriode,
  type VastgesteldePeriode,
} from './draagkrachtperiode.js';
import type { Huishouden, Parameterrij, Parameterset } from './parameters.js';
import type {
  Bijstandsuitkomst,
  Draagkrachtinvoer,
  Draagkrachtuitkomst,
  Drempeluitkomst,
  Rekenversie,
} from './rekenregels.js';

// R-065, R-066 en R-067 De hele berekening bij één aanvraag: de draagkracht, wat er van over is, de drempel en het bedrag
// (docs/context/inkomen/regels.md; ADR-0048).
// - Verbruik voor andere bijzondere kosten kent het systeem niet; de consulent geeft het op, met waar het uit blijkt [P] (U4).
// - Naar eerdere kosten vraagt hij alleen als de drempel daarom vraagt [P] (J8; B-020 art. 5 lid 1 onder c [F]).
// - Een draagkrachtperiode begint pas te bestaan met een besluit. Loopt er een, dan telt wat daar is vastgesteld min wat eerdere besluiten verbruikten, en
//   opent de aanvraag geen nieuwe (V-I22). Wat de feiten van nu geven, staat er wel bij: is dat minder, dan kan de draagkracht op verzoek omlaag.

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
  /** Waarom de inwoner om een lagere draagkracht vraagt dan voor de lopende periode is vastgesteld; null als dat niet speelt. */
  readonly verlaging: string | null;
}

export interface Bijstandsberekening extends Draagkrachtuitkomst, Bijstandsuitkomst {
  readonly regels: string;
  readonly invoer: Bijstandsinvoer;
  readonly parameters: Parameterset;
  /** De periode die voor deze aanvraag telt: de lopende, of de nieuwe die ze opent. */
  readonly periode: Draagkrachtperiode;
  /** Wat er al voor deze periode was vastgesteld en verbruikt; null als de aanvraag een nieuwe opent. */
  readonly lopend: LopendeDraagkracht | null;
  /** `draagkracht` is wat de feiten van nu geven; dit is de draagkracht die telt. */
  readonly geldendeDraagkracht: Centen;
  readonly draagkrachtNogOver: Centen;
  readonly drempel: Drempeluitkomst;
}

export type Berekeningspoging =
  | { readonly soort: 'berekend'; readonly berekening: Bijstandsberekening }
  /** Een van beiden heeft een lopende periode alleen of met een ander: dezelfde maanden zouden dan twee keer tellen (R-099). */
  | { readonly soort: 'andere draagkrachtperiode' }
  | Exclude<Draagkrachtpoging, { readonly soort: 'berekend' }>;

/** Voor wie er gerekend wordt. Zonder opgave een alleenstaande die nooit met een ander een periode had. */
interface Rekenkeuzes {
  readonly huishouden?: Huishouden;
  /** Perioden van een van beiden alleen, of met een ander. */
  readonly andere?: readonly Draagkrachtperiode[];
  readonly versies?: readonly Rekenversie[];
}

/** Rekent met wat gold op de eerste dag van de maand van aanvraag. */
export function berekenAanvraag(
  invoer: Bijstandsinvoer,
  aangevraagdOp: Kalenderdatum,
  rijen: readonly Parameterrij[],
  /** Wat er voor deze inwoner, of voor dit stel samen, al is vastgesteld. */
  perioden: readonly VastgesteldePeriode[] = [],
  { huishouden = 'alleenstaande', andere = [], versies = REKENREGELS }: Rekenkeuzes = {},
): Berekeningspoging {
  const { maandinkomen, vermogen } = invoer;
  const poging = berekenDraagkracht({ maandinkomen, vermogen }, aangevraagdOp, rijen, versies, huishouden);
  if (poging.soort !== 'berekend') return poging;
  const { regels, parameters } = poging.berekening;
  const nieuw = nieuwePeriode(aangevraagdOp, parameters.draagkrachtperiode.waarde);
  if (lopendePeriode(andere, nieuw) !== null) return { soort: 'andere draagkrachtperiode' };
  const gevonden = lopendePeriode(perioden, nieuw);
  const lopend = gevonden && lopendeDraagkracht(gevonden);
  return { soort: 'berekend', berekening: rekenNa({ regels, parameters, invoer, lopend }, aangevraagdOp, versies) };
}

/** Voert een bewaarde berekening opnieuw uit, met haar eigen regels, invoer en parameterrijen (V-I7). */
export function rekenNa(
  { regels, parameters, invoer, lopend }: Pick<Bijstandsberekening, 'regels' | 'parameters' | 'invoer' | 'lopend'>,
  aangevraagdOp: Kalenderdatum,
  versies: readonly Rekenversie[] = REKENREGELS,
): Bijstandsberekening {
  const { maandinkomen, vermogen, noodzakelijkeKosten, andereKosten, eerdereKosten } = invoer;
  const { stappen, draagkracht } = opnieuwUitvoeren(
    { regels, parameters, invoer: { maandinkomen, vermogen } },
    versies,
  );
  const geldend = geldendeDraagkracht(draagkracht, lopend, invoer.verlaging !== null);
  return {
    regels,
    invoer,
    parameters,
    periode: lopend
      ? { begin: lopend.begin, einde: lopend.einde }
      : nieuwePeriode(aangevraagdOp, parameters.draagkrachtperiode.waarde),
    lopend,
    stappen,
    draagkracht,
    geldendeDraagkracht: geldend,
    ...berekenBijstand(
      noodzakelijkeKosten,
      { regels, draagkracht: geldend },
      [...(lopend ? [lopend.verbruikt] : []), ...andereKosten.map((k) => k.bedrag)],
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
export const MAX_VERLAGINGSREDEN = 500;

export type Berekeningsfout =
  | 'bedrag zonder herkomst'
  | 'herkomst te lang'
  | 'eerdere kosten nodig'
  | 'eerdere kosten niet nodig'
  | 'draagkracht wordt niet lager'
  | 'verlaging zonder reden'
  | 'reden voor verlaging te lang';

/** Waarom wat de consulent opgaf niet klopt, of null. `berekening` is die met deze invoer. */
export function berekeningsfout(berekening: Bijstandsberekening, aangevraagdOp: Kalenderdatum): Berekeningsfout | null {
  const { invoer, drempel, lopend } = berekening;
  const opgegeven = [...invoer.andereKosten, ...(invoer.eerdereKosten === null ? [] : [invoer.eerdereKosten])];
  if (opgegeven.some((o) => o.herkomst.trim() === '')) return 'bedrag zonder herkomst';
  if (opgegeven.some((o) => o.herkomst.length > MAX_HERKOMST)) return 'herkomst te lang';
  if (invoer.verlaging !== null) {
    if (lopend === null || berekening.draagkracht >= lopend.bedrag) return 'draagkracht wordt niet lager';
    if (invoer.verlaging.trim() === '') return 'verlaging zonder reden';
    if (invoer.verlaging.length > MAX_VERLAGINGSREDEN) return 'reden voor verlaging te lang';
  }
  if (drempel.uitkomst === 'eerdere kosten nodig') return 'eerdere kosten nodig';
  if (invoer.eerdereKosten === null) return null;
  const zonder = rekenNa({ ...berekening, invoer: { ...invoer, eerdereKosten: null } }, aangevraagdOp);
  return zonder.drempel.uitkomst === 'eerdere kosten nodig' ? null : 'eerdere kosten niet nodig';
}

/**
 * Wat een vastgesteld besluit van de draagkracht verbruikt: het deel van de noodzakelijke kosten dat de inwoner zelf draagt, en nooit meer dan er over is
 * (R-065). Een afwijzing verbruikt dus ook. Bij een weigering om het drempelbedrag is dat een eigen keuze [P] ([Q] U4).
 */
export const verbruikBij = ({ invoer, draagkrachtNogOver }: Bijstandsberekening, toegekend: Centen | null): Centen =>
  centen(Math.min(draagkrachtNogOver, Math.max(0, invoer.noodzakelijkeKosten - (toegekend ?? 0))));

/** De vaststelling die bij een besluit op deze berekening hoort; null als wat er voor de periode al stond, blijft gelden. */
export function nieuweVaststelling({ lopend, geldendeDraagkracht: bedrag, invoer }: Bijstandsberekening): {
  readonly volgnummer: number;
  readonly bedrag: Centen;
  readonly reden: string | null;
} | null {
  if (lopend === null) return { volgnummer: 1, bedrag, reden: null };
  return bedrag < lopend.bedrag ? { volgnummer: lopend.vaststelling + 1, bedrag, reden: invoer.verlaging } : null;
}
