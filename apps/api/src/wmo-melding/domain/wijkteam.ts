import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-082 Welk team de nieuwe meldingen uit een wijk krijgt (docs/context/wmo-melding/regels.md; ADR-0027, aanvulling 2026-12-29; akkoord van Matthijs op
// 2026-12-29). Eigen productregel [P]. Een wijk hoort bij hoogstens één team, met een ingangsdag; een team mag meer wijken hebben. Wat er geldt, volgt uit
// de vastleggingen. Dit is de enige plek met deze regel; de dag komt binnen als parameter.

export interface Wijkteamrij {
  /** Oplopend: bij dezelfde ingangsdag telt het hoogste nummer. */
  readonly id: number;
  readonly wijkcode: string;
  readonly geldtVan: Kalenderdatum;
  /** Null: vanaf deze dag hoort de wijk bij geen team. */
  readonly team: string | null;
  /** Deze rij haalt weg wat er op die dag zou ingaan. */
  readonly ingetrokken: boolean;
}

/** Wat er per ingangsdag overblijft voor een wijk, zonder wat is ingetrokken. De vroegste dag eerst. */
function perDag(rijen: readonly Wijkteamrij[], wijkcode: string): Wijkteamrij[] {
  const laatste = new Map<string, Wijkteamrij>();
  for (const r of rijen.filter((r) => r.wijkcode === wijkcode).sort((a, b) => a.id - b.id)) laatste.set(r.geldtVan, r);
  return [...laatste.values()].filter((r) => !r.ingetrokken).sort((a, b) => (a.geldtVan < b.geldtVan ? -1 : 1));
}

/** De rij die op deze dag geldt, ook een zonder team; undefined als er nog niets geldt. */
export const geldendWijkteam = (
  rijen: readonly Wijkteamrij[],
  wijkcode: string,
  dag: Kalenderdatum,
): Wijkteamrij | undefined => perDag(rijen, wijkcode).findLast((r) => r.geldtVan <= dag);

/** Het team op deze dag, of null. */
export const teamOp = (rijen: readonly Wijkteamrij[], wijkcode: string, dag: Kalenderdatum): string | null =>
  geldendWijkteam(rijen, wijkcode, dag)?.team ?? null;

/** Wat er na deze dag nog ingaat, de vroegste eerst. */
export const geplandeWijkteams = (rijen: readonly Wijkteamrij[], wijkcode: string, dag: Kalenderdatum): Wijkteamrij[] =>
  perDag(rijen, wijkcode).filter((r) => r.geldtVan > dag);

/** Het nummer van de laatste vastlegging over deze wijk; 0 als er nog niets is vastgelegd. */
export const laatsteWijknummer = (rijen: readonly Wijkteamrij[], wijkcode: string): number =>
  rijen.reduce((hoogste, r) => (r.wijkcode === wijkcode ? Math.max(hoogste, r.id) : hoogste), 0);
