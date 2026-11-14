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
    .sort(opId);
}

// ADR-0034: de eigen teams met hun consulenten, voor de keuzelijst bij herverdelen en overdragen (R-010). Uit
// R-022 en T3: een consulent van een team is een lid met de rol `consulent` in dát team; wie er alleen teamleider
// is, hoort er niet bij. Een vaste, uitlegbare volgorde [P]: alfabetisch op naam (Nederlandse volgorde), bij
// gelijke naam op ID; wie geen naam heeft, achteraan, op ID.

/** Een lid van een team met de rol en de weergavenaam (of null als die er niet is). */
export interface LidMetNaam {
  readonly team: string;
  readonly medewerker: string;
  readonly rol: Teamrol;
  readonly naam: string | null;
}

/** Iets met een ID en een naam, zoals een team of een collega. */
export interface MetNaam {
  readonly id: string;
  readonly naam: string | null;
}

const NEDERLANDSE_VOLGORDE = new Intl.Collator('nl');

function opId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** De vaste volgorde: op naam, dan op ID; zonder naam achteraan (ADR-0034). */
export function opNaamDanId(a: MetNaam, b: MetNaam): number {
  if (a.naam !== null && b.naam !== null) {
    const opNaam = NEDERLANDSE_VOLGORDE.compare(a.naam, b.naam);
    if (opNaam !== 0) return opNaam;
  } else if (a.naam !== b.naam) {
    return a.naam === null ? 1 : -1;
  }
  return opId(a.id, b.id);
}

/** De consulenten van een team (R-022, T3), elk één keer, in de vaste volgorde. Wie alleen teamleider is, niet. */
export function consulentenVan(team: string, leden: readonly LidMetNaam[]): MetNaam[] {
  const consulenten = new Map<string, string | null>();
  for (const lid of leden) {
    if (lid.team === team && lid.rol === 'consulent') consulenten.set(lid.medewerker, lid.naam);
  }
  return [...consulenten].map(([id, naam]) => ({ id, naam })).sort(opNaamDanId);
}
