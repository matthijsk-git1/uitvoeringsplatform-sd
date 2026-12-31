import { type Kalenderdatum, dagenTussen, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// R-089 van wmo-aanvraag en R-094 van jeugd: uitstel met instemming (docs/context/wmo-aanvraag/regels.md; ADR-0055). Voor elk domein gelijk.
// - B-007, Awb art. 4:15 lid 2 onder a [F]: de beslistermijn staat stil gedurende het uitstel waarmee de aanvrager schriftelijk instemde.
// - Een e-mail telt als schriftelijk [A], [Q] jurist. Hoogstens een jaar, en geen uitstel van een termijn die al voorbij is [P].
// Hoe de dagen in de beslistermijn tellen, staat bij elk domein in `beslistermijn.ts` (R-026 van wmo-aanvraag, R-038 van jeugd).

export const UITSTELWEGEN = ['brief', 'e-mail'] as const;
export type Uitstelweg = (typeof UITSTELWEGEN)[number];

/** De dagen waarop de termijn stilstaat, beide meegeteld, en sinds wanneer dat bekend is. */
export interface Uitstelperiode {
  readonly ingestemdOp: Kalenderdatum;
  readonly eersteDag: Kalenderdatum;
  readonly laatsteDag: Kalenderdatum;
}

export interface Uitstel extends Uitstelperiode {
  readonly weg: Uitstelweg;
}

export interface Uitstelinvoer {
  readonly ingestemdOp?: string | undefined;
  readonly weg?: string | undefined;
  readonly eersteDag?: string | undefined;
  readonly laatsteDag?: string | undefined;
}

export type Uitstelfout =
  | 'onbekende manier van instemmen'
  | 'dag van instemmen is geen datum'
  | 'dag van instemmen in de toekomst'
  | 'dag van instemmen voor de aanvraag'
  | 'eerste dag is geen datum'
  | 'laatste dag is geen datum'
  | 'eerste dag voor de dag van instemmen'
  | 'eerste dag na het einde van de termijn'
  | 'laatste dag voor de eerste dag'
  | 'laatste dag te ver weg';

/** [P] Tegen een tikfout in het jaar. */
const MAX_DAGEN = 365;

function leesDag(waarde: string | undefined): Kalenderdatum | undefined {
  try {
    return kalenderdatum((waarde ?? '').trim());
  } catch {
    return undefined;
  }
}

export function toetsUitstel(
  invoer: Uitstelinvoer,
  feiten: {
    readonly aanvraagdatum: Kalenderdatum;
    readonly vandaag: Kalenderdatum;
    /** Het einde van de beslistermijn zoals het nu is, met eerder uitstel; null als ze stilstaat (R-090): dan is ze nog niet voorbij. */
    readonly einddatum: Kalenderdatum | null;
  },
): { readonly geldig: true; readonly uitstel: Uitstel } | { readonly geldig: false; readonly fout: Uitstelfout } {
  const fout = (f: Uitstelfout) => ({ geldig: false, fout: f }) as const;
  const weg = UITSTELWEGEN.find((w) => w === invoer.weg);
  if (weg === undefined) return fout('onbekende manier van instemmen');
  const ingestemdOp = leesDag(invoer.ingestemdOp);
  if (ingestemdOp === undefined) return fout('dag van instemmen is geen datum');
  if (ingestemdOp > feiten.vandaag) return fout('dag van instemmen in de toekomst');
  if (ingestemdOp < feiten.aanvraagdatum) return fout('dag van instemmen voor de aanvraag');
  const eersteDag = leesDag(invoer.eersteDag);
  if (eersteDag === undefined) return fout('eerste dag is geen datum');
  const laatsteDag = leesDag(invoer.laatsteDag);
  if (laatsteDag === undefined) return fout('laatste dag is geen datum');
  if (eersteDag < ingestemdOp) return fout('eerste dag voor de dag van instemmen');
  if (feiten.einddatum !== null && eersteDag > feiten.einddatum) return fout('eerste dag na het einde van de termijn');
  if (laatsteDag < eersteDag) return fout('laatste dag voor de eerste dag');
  if (laatsteDag > plusDagen(eersteDag, MAX_DAGEN)) return fout('laatste dag te ver weg');
  return { geldig: true, uitstel: { ingestemdOp, weg, eersteDag, laatsteDag } };
}

/** Hoeveel dagen de termijn stilstaat. Een dag die in twee perioden valt, telt één keer. */
export function dagenUitstel(perioden: readonly Pick<Uitstelperiode, 'eersteDag' | 'laatsteDag'>[]): number {
  let geteldTot: Kalenderdatum | null = null;
  let dagen = 0;
  for (const { eersteDag, laatsteDag } of [...perioden].sort((a, b) => (a.eersteDag < b.eersteDag ? -1 : 1))) {
    const vanaf: Kalenderdatum = geteldTot !== null && geteldTot >= eersteDag ? plusDagen(geteldTot, 1) : eersteDag;
    if (laatsteDag < vanaf) continue;
    dagen += dagenTussen(vanaf, laatsteDag) + 1;
    geteldTot = laatsteDag;
  }
  return dagen;
}
