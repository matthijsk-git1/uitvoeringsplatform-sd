import {
  AANVULTEKST_VELDEN,
  type Aanvulling,
  type Aanvultekst,
  type Aanvulverzoek,
  type Gevraagdstuk,
  nietBehandelenOp,
  type Ontvangst,
  standVanDeAanvulling,
  type StandVanDeAanvulling,
  stelAanvultekstOp,
} from '../../afwijzen/domain/aanvulling.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Bekendmakingskanaal } from './besluit.js';

// R-094 De ouder om een aanvulling vragen (docs/context/jeugd/regels.md; ADR-0055). Wat voor elk domein gelijk is, staat in
// `afwijzen/domain/aanvulling.ts`. Bij Jeugd komt de bevoegdheid erbij (R-039): een brief gaat pas uit als de consulent haar kon openen. [P] Daarom
// telt een vraag per post vanaf die dag: eerder wist de ouder het niet, en stond de beslistermijn dus niet stil (B-007 art. 4:15 lid 1 onder a).

/** De vraag zoals ze in het bericht (momentopname, B-007 art. 2:25) en in de brief staat. */
export interface Jeugdaanvulvraag extends Aanvultekst {
  readonly aanvraagdatum: Kalenderdatum;
  readonly voorziening: string;
  readonly kind: string;
}

export const JEUGDAANVULVRAAG_VELDEN = [
  ...AANVULTEKST_VELDEN,
  'aanvraagdatum',
  'voorziening',
  'kind',
] as const satisfies readonly (keyof Jeugdaanvulvraag)[];

export const stelJeugdaanvulvraagOp = (
  verzoek: Aanvulverzoek,
  /** De namen zoals ze in de vraag staan. */
  { aanvraagdatum, voorziening, kind }: Pick<Jeugdaanvulvraag, 'aanvraagdatum' | 'voorziening' | 'kind'>,
): Jeugdaanvulvraag => ({ ...stelAanvultekstOp(verzoek), aanvraagdatum, voorziening, kind });

/** De laatste vraag met wat erop binnenkwam, zoals ze is vastgelegd. */
export interface Jeugdaanvulling extends Aanvulling {
  readonly verzoek: Aanvulverzoek & {
    readonly volgnummer: number;
    readonly kanaal: Bekendmakingskanaal;
    /** ISO-tijdstip. */
    readonly tijdstip: string;
  };
  /** Met het tijdstip (ISO) van vastleggen. */
  readonly ontvangen: readonly (Ontvangst & { readonly op: string })[];
  /** De eerste dag waarop de consulent de brief kon openen; null via het portaal, en zolang dat niet gebeurde. */
  readonly geopendOp: Kalenderdatum | null;
}

/** De vraag die de ouder kreeg, met de dag waarop ze uitging. Undefined als er geen is, of als de brief nog niet openging. */
export function geldendeAanvulling(laatste: Jeugdaanvulling | null): Jeugdaanvulling | undefined {
  if (laatste === null || laatste.verzoek.kanaal === 'portaal') return laatste ?? undefined;
  const { geopendOp, verzoek } = laatste;
  return geopendOp === null ? undefined : { ...laatste, verzoek: { ...verzoek, gevraagdOp: geopendOp } };
}

/** Met minder dan een dag om aan te vullen, heeft versturen geen zin [P]. */
const kanNogUit = ({ verzoek }: Jeugdaanvulling, vandaag: Kalenderdatum): boolean => vandaag < verzoek.uiterlijk;

/** Eén keer per aanvraag. Ging de brief nooit open en is er geen tijd meer, dan kreeg de ouder de vraag niet, en mag het opnieuw. */
export const magOmAanvullingVragen = (laatste: Jeugdaanvulling | null, vandaag: Kalenderdatum): boolean =>
  laatste === null || (geldendeAanvulling(laatste) === undefined && !kanNogUit(laatste, vandaag));

/** Waarom er geen brief (meer) te versturen is, of null. */
export function redenGeenAanvulbrief(
  laatste: Jeugdaanvulling | null,
  vandaag: Kalenderdatum,
): 'geen aanvulling gevraagd' | 'staat in het portaal' | 'termijn om aan te vullen voorbij' | null {
  if (laatste === null) return 'geen aanvulling gevraagd';
  if (laatste.verzoek.kanaal === 'portaal') return 'staat in het portaal';
  return kanNogUit(laatste, vandaag) ? null : 'termijn om aan te vullen voorbij';
}

/** Zoals de consulent en de jeugdbesluitvormer de vraag zien: zonder wie haar stelde. */
export interface AanvullingInJeugdbesluit extends StandVanDeAanvulling {
  /** Bij een brief de dag waarop ze voor het eerst openging, als dat al gebeurde. */
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  readonly kanaal: Bekendmakingskanaal;
  /** Is de vraag de deur uit? Bij een brief: kon de consulent haar openen? */
  readonly verstuurd: boolean;
  /** Mag de consulent het opnieuw vragen, omdat de brief nooit openging? */
  readonly opnieuw: boolean;
  /** Tot en met welke dag een besluit om de aanvraag niet te behandelen bekend kan worden; null als dat vandaag niet kan. */
  readonly nietBehandelenTotEnMet: Kalenderdatum | null;
}

/** Vaste velden, ook genest (ADR-0024 P6). */
export const JEUGDAANVULLING_VELDEN = {
  aanvulling: [
    'stand',
    'stukken',
    'gevraagdOp',
    'uiterlijk',
    'kanaal',
    'verstuurd',
    'opnieuw',
    'nietBehandelenTotEnMet',
  ],
  stuk: ['stuk', 'omschrijving', 'ontvangenOp', 'weg'],
} as const satisfies {
  readonly aanvulling: readonly (keyof AanvullingInJeugdbesluit)[];
  readonly stuk: readonly (keyof Gevraagdstuk)[];
};

export function aanvullingOmTeTonen(
  laatste: Jeugdaanvulling | null,
  vandaag: Kalenderdatum,
): AanvullingInJeugdbesluit | null {
  if (laatste === null) return null;
  const geldend = geldendeAanvulling(laatste);
  const { gevraagdOp, uiterlijk, kanaal } = (geldend ?? laatste).verzoek;
  return {
    ...standVanDeAanvulling(geldend ?? laatste, vandaag),
    gevraagdOp,
    uiterlijk,
    kanaal,
    verstuurd: geldend !== undefined,
    opnieuw: magOmAanvullingVragen(laatste, vandaag),
    nietBehandelenTotEnMet: nietBehandelenOp(geldend, vandaag)?.bekendTotEnMet ?? null,
  };
}
