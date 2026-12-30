import type { Kysely } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { parseVerdeelsoort, type Regelversie } from '../../domain/verdeelregel.js';
import type { Wijkteamrij } from '../../domain/wijkteam.js';

// De versies van de verdeelregels lezen (R-009 en R-076; migratie 0120). Welke er geldt, zegt `domain/verdeelregel.ts`; geen query rekent dat na.

export interface Teamversie extends Regelversie {
  readonly team: string;
}

/** Alle versies van dit team; zonder team die van elk team van de gemeente. */
export async function regelversies(db: Kysely<Schema>, team?: string): Promise<Teamversie[]> {
  const rijen = await db
    .selectFrom('verdeelregel')
    .select(['id', 'versie', 'team', 'soort', 'geldt_van', 'ingetrokken'])
    .where((eb) => (team === undefined ? eb.lit(true) : eb('team', '=', team)))
    .execute();
  return rijen.map((r) => ({
    id: r.id,
    versie: r.versie,
    team: r.team,
    soort: parseVerdeelsoort(r.soort),
    geldtVan: r.geldt_van === null ? null : kalenderdatum(r.geldt_van),
    ingetrokken: r.ingetrokken,
  }));
}

/** Alles wat er over deze wijk is vastgelegd (R-082, migratie 0126); zonder wijk over elke wijk van de gemeente. */
export async function wijkteams(db: Kysely<Schema>, wijkcode?: string): Promise<Wijkteamrij[]> {
  const rijen = await db
    .selectFrom('wijkteam')
    .select(['id', 'wijkcode', 'geldt_van', 'team', 'ingetrokken'])
    .where((eb) => (wijkcode === undefined ? eb.lit(true) : eb('wijkcode', '=', wijkcode)))
    .orderBy('id')
    .execute();
  return rijen.map((r) => ({
    id: Number(r.id),
    wijkcode: r.wijkcode,
    geldtVan: kalenderdatum(r.geldt_van),
    team: r.team,
    ingetrokken: r.ingetrokken,
  }));
}

/** De versies per team. */
export function perTeam<T extends { readonly team: string }>(versies: readonly T[]): ReadonlyMap<string, readonly T[]> {
  const per = new Map<string, T[]>();
  for (const v of versies) per.set(v.team, [...(per.get(v.team) ?? []), v]);
  return per;
}
