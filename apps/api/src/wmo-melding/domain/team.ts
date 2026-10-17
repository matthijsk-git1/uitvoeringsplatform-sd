// Teamleiderschap (docs/context/wmo-melding/besluiten-teamleider.md T1 en T5; ADR-0020).
// Eigen productregel [P], geen wettelijke regel: hoe een gemeente het werk in teams
// organiseert, regelt de Wmo niet. Teamleider ben je per team, via een lidmaatschap met de rol
// teamleider in dát team; lid zijn met een andere rol is niet genoeg.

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

/** De teams waarvan iemand teamleider is, elk één keer, op volgorde van team-ID. */
export function teamsAlsTeamleider(lidmaatschappen: readonly Lidmaatschap[]): string[] {
  const teams = new Set(lidmaatschappen.filter((l) => l.rol === 'teamleider').map((l) => l.team));
  return [...teams].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
