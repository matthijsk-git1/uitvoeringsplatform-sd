// R-022 Teamleiderschap per team (docs/context/wmo-melding/regels.md; besluiten-teamleider.md T1
// en T5; ADR-0020). Eigen productregel [P], geen wettelijke regel: hoe een gemeente het werk in teams
// organiseert, regelt de Wmo niet. Teamleider ben je per team, via een lidmaatschap met de rol
// teamleider in dát team; lid zijn met een andere rol is niet genoeg. De rol `teamleider` in het
// token toetst de use case zelf, met het doel (R-005).

export const TEAMROLLEN = ['consulent', 'teamleider'] as const;

export type Teamrol = (typeof TEAMROLLEN)[number];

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
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
