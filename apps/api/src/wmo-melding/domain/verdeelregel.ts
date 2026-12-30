import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-009 en R-076 Welke verdeelregel op een dag geldt (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29; akkoord van Matthijs op
// 2026-12-28). Eigen productregel [P]. Een team heeft versies met een ingangsdag; wat er geldt, volgt daaruit. Dit is de enige plek met deze regel:
// het verdelen, de inrichting, het beheer en het commando `inrichten` gebruiken haar. De dag komt binnen als parameter.

/** `geen`: het team verdeelt niet automatisch, net als een team zonder versies. `wijk` geldt nergens meer (migratie 0126), maar staat nog in oude versies. */
export const VERDEELSOORTEN = ['wijk', 'caseload', 'geen'] as const;
export type Verdeelsoort = (typeof VERDEELSOORTEN)[number];

export function parseVerdeelsoort(waarde: string): Verdeelsoort {
  const soort = VERDEELSOORTEN.find((s) => s === waarde);
  if (soort === undefined) throw new Error(`Onbekende soort verdeelregel: ${JSON.stringify(waarde)}`);
  return soort;
}

/** Eén versie van de verdeelregel van een team. */
export interface Regelversie {
  readonly id: string;
  /** De volgorde van vastleggen: bij dezelfde ingangsdag telt de hoogste. */
  readonly versie: number;
  readonly soort: Verdeelsoort;
  /** Null geldt vanaf het begin. */
  readonly geldtVan: Kalenderdatum | null;
  /** Deze versie haalt weg wat er op die dag zou ingaan. */
  readonly ingetrokken: boolean;
}

/** Wat er per ingangsdag overblijft: de hoogste versie van die dag, zonder wat is ingetrokken. De vroegste dag eerst. */
function perDag<T extends Regelversie>(versies: readonly T[]): T[] {
  const laatste = new Map<string, T>();
  for (const v of [...versies].sort((a, b) => a.versie - b.versie)) laatste.set(v.geldtVan ?? '', v);
  return [...laatste.entries()]
    .filter(([, v]) => !v.ingetrokken)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, v]) => v);
}

/** De versie die op deze dag geldt, ook als die `geen` is; undefined als er nog niets geldt. `versies` zijn die van één team. */
export const geldendeVersie = <T extends Regelversie>(versies: readonly T[], dag: Kalenderdatum): T | undefined =>
  perDag(versies).findLast((v) => v.geldtVan === null || v.geldtVan <= dag);

/** Hoe een team op deze dag verdeelt; zonder versie die geldt niet automatisch. */
export const soortOp = (versies: readonly Regelversie[], dag: Kalenderdatum): Verdeelsoort =>
  geldendeVersie(versies, dag)?.soort ?? 'geen';

/** Wat er na deze dag nog ingaat, de vroegste eerst. */
export const geplandeVersies = <T extends Regelversie>(
  versies: readonly T[],
  dag: Kalenderdatum,
): (T & { readonly geldtVan: Kalenderdatum })[] =>
  perDag(versies).filter((v): v is T & { geldtVan: Kalenderdatum } => v.geldtVan !== null && v.geldtVan > dag);

/** De laatst vastgelegde versie, ook als die nog moet ingaan of iets introk; 0 als er nog niets is vastgelegd. */
export const hoogsteVersie = (versies: readonly Regelversie[]): number =>
  versies.reduce((hoogste, { versie }) => Math.max(hoogste, versie), 0);
