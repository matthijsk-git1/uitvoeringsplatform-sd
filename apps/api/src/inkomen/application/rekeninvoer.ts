import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  berekenAanvraag,
  type Berekeningspoging,
  type Bijstandsberekening,
  type OpgegevenBedrag,
} from '../domain/bijstandsberekening.js';
import { type PeriodeVanPersonen, verdeelPerioden } from '../domain/draagkrachtperiode.js';
import { feitenVoorDeBeoordeling, type Feitsoort, type Inkomensfeit } from '../domain/inkomensfeit.js';
import type { Parameterrij } from '../domain/parameters.js';
import type { Vermogen } from '../domain/rekenregels.js';
import { huishoudenBij, personenBij } from './partner.js';

// R-067 Van de feiten bij een aanvraag naar een berekening (docs/context/inkomen/regels.md; ADR-0048). Een proefberekening, een vastgelegde berekening en
// de vraag of die nog klopt gaan alle drie hierlangs, zodat ze nooit iets anders laten zien (les 7 uit de praktijk).

/** Wat de consulent zelf opgeeft; al het andere komt uit de feiten en de parameters. */
export interface Opgave {
  readonly andereKosten: readonly OpgegevenBedrag[];
  readonly eerdereKosten: OpgegevenBedrag | null;
  /** Waarom de inwoner om een lagere draagkracht vraagt dan voor de lopende periode is vastgesteld (R-065). */
  readonly verlaging: string | null;
}

/** De feiten waar een berekening op rust: het bedrag, wat meetelt, en de leefvorm die bij de norm hoort (R-062). */
const NODIG = ['eigen bijdrage', 'inkomen', 'vermogen', 'leefvorm'] as const satisfies readonly Feitsoort[];
/** Staat er een partner bij de aanvraag, dan ook het antwoord van die partner (R-098). Een nee houdt de route al eerder tegen. */
const NODIG_MET_PARTNER = [...NODIG, 'toestemming partner'] as const satisfies readonly Feitsoort[];

export type NietTeBerekenen =
  | Exclude<Berekeningspoging, { readonly soort: 'berekend' }>
  | { readonly soort: 'feiten ontbreken'; readonly feiten: readonly Feitsoort[] };

export type Rekenpoging =
  | {
      readonly soort: 'berekend';
      readonly berekening: Bijstandsberekening;
      /** De volgnummers van de gebruikte feiten. */
      readonly feiten: readonly number[];
    }
  | NietTeBerekenen;

export function rekenMetFeiten(
  aanvraag: {
    readonly datumVanOntvangst: Kalenderdatum;
    readonly persoon: string;
    readonly partner: string | null;
  },
  feiten: readonly Inkomensfeit[],
  parameters: readonly Parameterrij[],
  /** Wat er voor deze inwoner of de partner al is vastgesteld en verbruikt, samen of apart. */
  perioden: readonly PeriodeVanPersonen[],
  opgave: Opgave,
  vandaag: Kalenderdatum,
): Rekenpoging {
  const tellend = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag);
  const { 'eigen bijdrage': bijdrage, inkomen, vermogen, leefvorm, 'toestemming partner': toestemming } = tellend;
  const nodig = aanvraag.partner === null ? NODIG : NODIG_MET_PARTNER;
  const ontbreekt = nodig.filter((soort) => tellend[soort] === null);
  if (bijdrage === null || inkomen === null || vermogen === null || leefvorm === null || ontbreekt.length > 0) {
    return { soort: 'feiten ontbreken', feiten: ontbreekt };
  }
  const { eigen, andere } = verdeelPerioden(perioden, personenBij(aanvraag));
  const poging = berekenAanvraag(
    {
      noodzakelijkeKosten: bijdrage.bedrag,
      maandinkomen: inkomen.bedrag,
      vermogen: vermogenUit(vermogen),
      ...opgave,
    },
    aanvraag.datumVanOntvangst,
    parameters,
    eigen,
    { huishouden: huishoudenBij(aanvraag), andere },
  );
  return poging.soort === 'berekend'
    ? {
        ...poging,
        feiten: [bijdrage, inkomen, vermogen, leefvorm, ...(aanvraag.partner === null ? [] : [toestemming])]
          .flatMap((f) => f?.volgnummer ?? [])
          .sort((a, b) => a - b),
      }
    : poging;
}

/** Zonder bedrag ligt het vermogen niet boven de grens die op het scherm stond (R-060). */
export const vermogenUit = (feit: Extract<Inkomensfeit, { readonly soort: 'vermogen' }>): Vermogen =>
  feit.bedrag === null
    ? { bovenDeGrens: false, getoondeGrens: feit.getoondeGrens }
    : { bovenDeGrens: true, bedrag: feit.bedrag };
