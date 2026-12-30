import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-077 Vanaf hoeveel resterende dagen een termijn op `let op` staat (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 2;
// akkoord van Matthijs op 2026-12-28). Eigen productregel [P]. De termijn zelf staat bij het domein; hier staat alleen het aantal dagen, met een
// ingangsdag. Een rij verandert nooit: iets anders is een nieuwe rij. De dag komt binnen als parameter.

export const TERMIJNEN = ['wmo-onderzoek', 'wmo-beslissen', 'jeugd-beslissen', 'inkomen-beslissen'] as const;
export type Termijn = (typeof TERMIJNEN)[number];

export interface Kader {
  readonly domein: Domein;
  /** Het aantal dagen als de gemeente niets instelde. */
  readonly standaard: number;
  /** Lager kan niet: anders zet een gemeente het signaal uit. */
  readonly laagste: number;
  /** Hoger kan niet: anders toont elke zaak vanaf de eerste dag `let op`. */
  readonly hoogste: number;
}

/** De database bewaakt de laagste en de hoogste ook (migratie 0121); een test houdt ze gelijk. */
export const KADERS: Readonly<Record<Termijn, Kader>> = {
  'wmo-onderzoek': { domein: 'wmo', standaard: 14, laagste: 7, hoogste: 28 },
  'wmo-beslissen': { domein: 'wmo', standaard: 5, laagste: 3, hoogste: 10 },
  'jeugd-beslissen': { domein: 'jeugd', standaard: 14, laagste: 7, hoogste: 28 },
  'inkomen-beslissen': { domein: 'inkomen', standaard: 14, laagste: 7, hoogste: 28 },
};

export function parseTermijn(waarde: string): Termijn {
  const termijn = TERMIJNEN.find((t) => t === waarde);
  if (termijn === undefined) throw new Error(`Onbekende termijn: ${JSON.stringify(waarde)}`);
  return termijn;
}

/** Eén vastlegging. */
export interface Signaalgrensrij {
  /** De volgorde van vastleggen: bij dezelfde ingangsdag telt de hoogste. */
  readonly volgnummer: number;
  readonly termijn: Termijn;
  readonly geldtVan: Kalenderdatum;
  /** Null haalt weg wat er op die dag zou ingaan. */
  readonly dagen: number | null;
}

/** Een grens die nog ingaat. */
export interface GeplandeGrens {
  readonly ingangsdag: Kalenderdatum;
  readonly dagen: number;
}

/** Wat er per ingangsdag overblijft voor een termijn: de laatste vastlegging van die dag, zonder wat is ingetrokken. De vroegste dag eerst. */
function perDag(rijen: readonly Signaalgrensrij[], termijn: Termijn): GeplandeGrens[] {
  const laatste = new Map<Kalenderdatum, number | null>();
  const vanTermijn = rijen.filter((r) => r.termijn === termijn).sort((a, b) => a.volgnummer - b.volgnummer);
  for (const { geldtVan, dagen } of vanTermijn) laatste.set(geldtVan, dagen);
  return [...laatste]
    .flatMap(([ingangsdag, dagen]) => (dagen === null ? [] : [{ ingangsdag, dagen }]))
    .sort((a, b) => (a.ingangsdag < b.ingangsdag ? -1 : 1));
}

/** Vanaf hoeveel dagen deze termijn op deze dag `let op` toont. */
export const grensOp = (rijen: readonly Signaalgrensrij[], termijn: Termijn, dag: Kalenderdatum): number =>
  perDag(rijen, termijn).findLast((r) => r.ingangsdag <= dag)?.dagen ?? KADERS[termijn].standaard;

/** Wat er na deze dag nog ingaat, de vroegste eerst. */
export const geplandeGrenzen = (
  rijen: readonly Signaalgrensrij[],
  termijn: Termijn,
  dag: Kalenderdatum,
): GeplandeGrens[] => perDag(rijen, termijn).filter((r) => r.ingangsdag > dag);

/** Het nummer van de laatste vastlegging van een termijn; 0 zonder. */
export const laatsteNummer = (rijen: readonly Signaalgrensrij[], termijn: Termijn): number =>
  Math.max(0, ...rijen.filter((r) => r.termijn === termijn).map((r) => r.volgnummer));

export type Dringendheid = 'ruim' | 'let op' | 'vandaag' | 'verstreken';

/** Hoe dringend een lopende termijn is: alleen de grens tussen `ruim` en `let op` verschilt per gemeente. */
export function dringendheid(resterendeDagen: number, letOpVanaf: number): Dringendheid {
  if (resterendeDagen > letOpVanaf) return 'ruim';
  if (resterendeDagen > 0) return 'let op';
  return resterendeDagen === 0 ? 'vandaag' : 'verstreken';
}
