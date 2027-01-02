import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Huishouden, Parameterset, ParametersetVoor } from './parameters.js';

// R-065, R-066 en R-067 Wat elke versie van de rekenregels levert (docs/context/inkomen/regels.md; ADR-0048). De som zelf staat per versie in
// een eigen bestand. Verandert deze vorm, dan blijven de bewaarde berekeningen van oudere versies hetzelfde geven [P].

/** Of het vermogen boven de getoonde grens ligt; alleen bij ja is het bedrag gevraagd (R-060, P1). */
export type Vermogen =
  | { readonly bovenDeGrens: false; readonly getoondeGrens: Centen }
  | { readonly bovenDeGrens: true; readonly bedrag: Centen };

export interface Draagkrachtinvoer {
  /** Netto, met vakantietoeslag; de consulent legt één bedrag vast [P] (U3). */
  readonly maandinkomen: Centen;
  readonly vermogen: Vermogen;
}

/** Genoeg om de draagkracht zelf na te rekenen. Een tienduizendste is een tienduizendste van een cent. */
export interface Draagkrachtstappen {
  readonly uitVermogen: Centen;
  readonly vrijgesteldInkomenInTienduizendsten: number;
  readonly inkomenDaarbovenInTienduizendsten: number;
  /** In centen, met de cijfers achter de punt die bij het afronden vervallen. */
  readonly uitInkomenVoorAfronden: string;
  readonly uitInkomen: Centen;
}

export interface Draagkrachtuitkomst {
  readonly stappen: Draagkrachtstappen;
  readonly draagkracht: Centen;
}

export interface Bijstandsinvoer {
  readonly noodzakelijkeKosten: Centen;
  /** De draagkracht die in deze periode nog niet is verbruikt (R-065). */
  readonly draagkrachtNogOver: Centen;
}

export interface Bijstandsuitkomst {
  /** Dit deel van de draagkracht verbruikt het besluit, ook bij een afwijzing wegens draagkracht. */
  readonly zelfTeDragen: Centen;
  /** Nul betekent: afwijzing wegens draagkracht. */
  readonly bijstand: Centen;
}

export interface Drempelinvoer {
  readonly noodzakelijkeKosten: Centen;
  /** De andere noodzakelijke kosten in de twaalf maanden tot de aanvraag; null als er nog niet naar is gevraagd. */
  readonly eerdereKosten: Centen | null;
}

export type Drempeluitkomst =
  | { readonly uitkomst: 'niet toegepast' }
  /** `weigeren kan` is geen weigering: een mens besluit (R-066). */
  | { readonly uitkomst: 'erboven' | 'eerdere kosten nodig' | 'weigeren kan'; readonly drempelbedrag: Centen };

/** Elk huishouden heeft eigen regels (ADR-0056, optie 3A): zo verandert er niets voor wie alleen woont. */
export interface Rekenregels<P extends Parameterset = ParametersetVoor<'alleenstaande'>> {
  readonly ingangsdatum: `${number}-${number}-${number}`;
  readonly uitgave: number;
  /** Leeg is voor een alleenstaande. */
  readonly voor?: Huishouden;
  draagkracht(invoer: Draagkrachtinvoer, parameters: P): Draagkrachtuitkomst;
  bijstand(invoer: Bijstandsinvoer): Bijstandsuitkomst;
  drempel(invoer: Drempelinvoer, parameters: P): Drempeluitkomst;
}

export type Rekenversie = Rekenregels<Parameterset>;

/** De naam die bij een bewaarde berekening staat, bijvoorbeeld "2027-01-01, uitgave 1" of "2027-01-01, gehuwden, uitgave 1". */
export function naamVan({ ingangsdatum, uitgave, voor = 'alleenstaande' }: Rekenversie): string {
  return [ingangsdatum, ...(voor === 'alleenstaande' ? [] : [voor]), `uitgave ${uitgave}`].join(', ');
}

/** De regels die op deze dag voor dit huishouden gelden: de laatste ingangsdatum, en daarvan de hoogste uitgave. Null als er nog geen regels waren. */
export function regelsVoor(
  versies: readonly Rekenversie[],
  dag: Kalenderdatum,
  huishouden: Huishouden = 'alleenstaande',
): Rekenversie | null {
  const [laatste] = versies
    .filter((v) => v.ingangsdatum <= dag && (v.voor ?? 'alleenstaande') === huishouden)
    .sort((a, b) =>
      a.ingangsdatum === b.ingangsdatum ? b.uitgave - a.uitgave : a.ingangsdatum < b.ingangsdatum ? 1 : -1,
    );
  return laatste ?? null;
}
