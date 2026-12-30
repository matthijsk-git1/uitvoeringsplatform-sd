import { INKOMEN_TEAMROLLEN } from '../../inkomen/domain/inkomensteam.js';
import { JEUGD_TEAMROLLEN } from '../../jeugd/domain/jeugdteam.js';
import type { Domein } from './doelomschrijving.js';

// De rollen in een team, per domein (R-022, R-023; ADR-0042). Een lid van een team heeft alleen een rol van het domein van dat
// team; de database bewaakt dat ook (migratie 0087). Per domein één rol die behandelt en één die leidt: daar hangen de
// regels van het beheer aan (BH8). Eigen productregel [P]: hoe een gemeente het werk in teams organiseert, regelt geen bron.

interface Teamrollen {
  readonly behandelt: string;
  readonly leidt: string;
}

export const TEAMROLLEN_PER_DOMEIN = {
  wmo: { behandelt: 'consulent', leidt: 'teamleider' },
  jeugd: JEUGD_TEAMROLLEN,
  inkomen: INKOMEN_TEAMROLLEN,
} as const satisfies Readonly<Record<Domein, Teamrollen>>;

type PerDomein = (typeof TEAMROLLEN_PER_DOMEIN)[Domein];

/** Een rol in een team, van welk domein ook. */
export type RolInTeam = PerDomein['behandelt'] | PerDomein['leidt'];

export const ROLLEN_IN_EEN_TEAM = Object.values(TEAMROLLEN_PER_DOMEIN).flatMap((r) => [
  r.behandelt,
  r.leidt,
]) as readonly RolInTeam[];

export function parseRolInTeam(waarde: string): RolInTeam {
  const rol = ROLLEN_IN_EEN_TEAM.find((r) => r === waarde);
  if (rol === undefined) throw new Error(`Onbekende rol in een team: ${JSON.stringify(waarde)}`);
  return rol;
}

/** Past de rol bij een team van dit domein? */
export function pastBijDomein(rol: RolInTeam, domein: Domein): boolean {
  const { behandelt, leidt } = TEAMROLLEN_PER_DOMEIN[domein];
  return rol === behandelt || rol === leidt;
}

/** Heeft wie deze rol heeft, zelf zaken in het team? */
export function behandelt(rol: RolInTeam): boolean {
  return Object.values(TEAMROLLEN_PER_DOMEIN).some((r) => r.behandelt === rol);
}

/** De rollen die een team leiden, een per domein. */
export const LEIDENDE_ROLLEN: readonly string[] = Object.values(TEAMROLLEN_PER_DOMEIN).map((r) => r.leidt);

/** Leidt wie deze rol heeft, het team? */
export function leidt(rol: RolInTeam): boolean {
  return LEIDENDE_ROLLEN.includes(rol);
}
