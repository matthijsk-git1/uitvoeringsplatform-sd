import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-078 Welke controle er op een dag aan staat (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 3; akkoord van Matthijs op
// 2026-12-29). Eigen productregel [P]. Wat elke controle doet, staat bij het domein; hier staat alleen of ze aan staat, met een ingangsdag. Een rij
// verandert nooit: iets anders is een nieuwe rij. De dag komt binnen als parameter.

/**
 * - `toets`: een collega toetst elk besluit van de Wmo (R-029 van wmo-aanvraag);
 * - `andere-vaststeller`: wie een besluit van de Wmo voorbereidde, stelt het niet vast (R-030 van wmo-aanvraag);
 * - `alleen-voor-jezelf`: een inwoner meldt niet namens een ander (R-007).
 */
export const CONTROLES = ['toets', 'andere-vaststeller', 'alleen-voor-jezelf'] as const;
export type Controle = (typeof CONTROLES)[number];

/** Zonder vastlegging staat een controle aan: dan gaat er nooit een uit doordat er iets ontbreekt. */
const ZONDER_VASTLEGGING = true;

export function parseControle(waarde: string): Controle {
  const controle = CONTROLES.find((c) => c === waarde);
  if (controle === undefined) throw new Error(`Onbekende controle: ${JSON.stringify(waarde)}`);
  return controle;
}

/** Eén vastlegging. */
export interface Controlerij {
  /** De volgorde van vastleggen: bij dezelfde ingangsdag telt de hoogste. */
  readonly volgnummer: number;
  readonly controle: Controle;
  readonly geldtVan: Kalenderdatum;
  /** Null haalt weg wat er op die dag zou ingaan. */
  readonly aan: boolean | null;
}

/** Een stand die nog ingaat. */
export interface GeplandeControle {
  readonly ingangsdag: Kalenderdatum;
  readonly aan: boolean;
}

/** Wat er per ingangsdag overblijft voor een controle: de laatste vastlegging van die dag, zonder wat is ingetrokken. De vroegste dag eerst. */
function perDag(rijen: readonly Controlerij[], controle: Controle): GeplandeControle[] {
  const laatste = new Map<Kalenderdatum, boolean | null>();
  const vanControle = rijen.filter((r) => r.controle === controle).sort((a, b) => a.volgnummer - b.volgnummer);
  for (const { geldtVan, aan } of vanControle) laatste.set(geldtVan, aan);
  return [...laatste]
    .flatMap(([ingangsdag, aan]) => (aan === null ? [] : [{ ingangsdag, aan }]))
    .sort((a, b) => (a.ingangsdag < b.ingangsdag ? -1 : 1));
}

/** Of deze controle op deze dag aan staat. */
export const staatAan = (rijen: readonly Controlerij[], controle: Controle, dag: Kalenderdatum): boolean =>
  perDag(rijen, controle).findLast((r) => r.ingangsdag <= dag)?.aan ?? ZONDER_VASTLEGGING;

/** Wat er na deze dag nog ingaat, de vroegste eerst. */
export const geplandeControles = (
  rijen: readonly Controlerij[],
  controle: Controle,
  dag: Kalenderdatum,
): GeplandeControle[] => perDag(rijen, controle).filter((r) => r.ingangsdag > dag);

/** Het nummer van de laatste vastlegging van een controle; 0 zonder. */
export const laatsteNummer = (rijen: readonly Controlerij[], controle: Controle): number =>
  Math.max(0, ...rijen.filter((r) => r.controle === controle).map((r) => r.volgnummer));
