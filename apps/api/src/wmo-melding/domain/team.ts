import { type MetNaam, opId, opNaamDanId } from '../../volgorde.js';

// R-022 Teamleiderschap per team (docs/context/wmo-melding/regels.md; besluiten-teamleider.md T1
// en T5; ADR-0020). Eigen productregel [P], geen wettelijke regel: hoe een gemeente het werk in teams
// organiseert, regelt de Wmo niet. Teamleider ben je per team, via een lidmaatschap met de rol
// teamleider in dát team; lid zijn met een andere rol is niet genoeg. De rol `teamleider` in het
// token toetst de use case zelf, met het doel (R-005).

export const TEAMROLLEN = ['consulent', 'teamleider'] as const;

export type Teamrol = (typeof TEAMROLLEN)[number];

/** Een lidmaatschap van een ander domein, zoals een Jeugdteam, telt voor de Wmo niet (ADR-0042). */
export function isTeamrol(waarde: string): waarde is Teamrol {
  return TEAMROLLEN.some((r) => r === waarde);
}

export function parseTeamrol(waarde: string): Teamrol {
  const rol = TEAMROLLEN.find((r) => r === waarde);
  if (rol === undefined) throw new Error(`Onbekende rol in een team: ${JSON.stringify(waarde)}`);
  return rol;
}

export interface Lidmaatschap {
  readonly team: string;
  readonly rol: Teamrol;
}

/** R-022: teamleider van een team, gegeven iemands rollen in dát team (T5). */
export function isTeamleiderVanTeam(rollenInHetTeam: readonly Teamrol[]): boolean {
  return rollenInHetTeam.includes('teamleider');
}

/** De teams waarvan iemand teamleider is (R-022), elk één keer, op volgorde van team-ID. */
export function teamsAlsTeamleider(lidmaatschappen: readonly Lidmaatschap[]): string[] {
  const teams = new Set(lidmaatschappen.map((l) => l.team));
  return [...teams]
    .filter((team) => isTeamleiderVanTeam(lidmaatschappen.filter((l) => l.team === team).map((l) => l.rol)))
    .sort(opId);
}

// ADR-0034: de eigen teams met hun consulenten, voor de keuzelijst bij herverdelen en overdragen (R-010). Uit
// R-022 en T3: een consulent van een team is een lid met de rol `consulent` in dát team; wie er alleen teamleider
// is, hoort er niet bij. De vaste volgorde staat in `volgorde.ts`.

/** Een lid van een team met de rol en de weergavenaam (of null als die er niet is). */
export interface LidMetNaam {
  readonly team: string;
  readonly medewerker: string;
  readonly rol: Teamrol;
  readonly naam: string | null;
}

/** De consulenten van een team (R-022, T3), elk één keer, in de vaste volgorde. Wie alleen teamleider is, niet. */
export function consulentenVan(team: string, leden: readonly LidMetNaam[]): MetNaam[] {
  const consulenten = new Map<string, string | null>();
  for (const lid of leden) {
    if (lid.team === team && lid.rol === 'consulent') consulenten.set(lid.medewerker, lid.naam);
  }
  return [...consulenten].map(([id, naam]) => ({ id, naam })).sort(opNaamDanId);
}
