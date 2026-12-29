import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Wijkuitkomst } from '../../wijk/domain/wijk.js';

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

/** Waarom een melding bij dit team ligt, voor de teamleider. Zonder de naam van de wijk: die zegt waar de cliënt woont. */
export const WAAROM_BIJ_TEAM = ['wijk', 'geen team bij de wijk', 'wijk onbekend', 'ander team'] as const;
export type WaaromBijTeam = (typeof WAAROM_BIJ_TEAM)[number];

/** Wat er op een melding staat over haar wijk, en of een teamleider haar ooit naar een ander team bracht (R-010). */
export interface Wijkgegevens {
  /** Null zolang het systeem de wijk nog niet zocht. */
  readonly wijkuitkomst: Wijkuitkomst | null;
  /** Of een vastlegging het team koos. */
  readonly doorWijk: boolean;
  readonly verplaatst: boolean;
}

/** Null als de wijk geen rol speelde: de gemeente heeft geen tabel met wijken, of de melding is van vóór deze regel. */
export function waaromBijTeam({ wijkuitkomst, doorWijk, verplaatst }: Wijkgegevens): WaaromBijTeam | null {
  if (verplaatst) return 'ander team';
  if (doorWijk) return 'wijk';
  switch (wijkuitkomst) {
    case 'gevonden':
      return 'geen team bij de wijk';
    case 'geen adres':
    case 'adres niet in de tabel':
      return 'wijk onbekend';
    case 'geen wijktabel':
    case 'niet bepaald':
    case null:
      return null;
  }
}
