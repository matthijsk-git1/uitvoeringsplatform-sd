import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { teamsMetTeamleider } from '../../../herverdeling/adapters/database/teams-van-domein.js';
import type { MijnTeamsopslag, MijnTeamstransacties, TeamsLezer } from '../../application/poorten.js';
import { isTeamrol, type Lidmaatschap, parseTeamrol } from '../../domain/team.js';
import { regelversies } from './verdeelregel-lezen.js';

/** Teams en lidmaatschappen, alleen lezen; elke aanroep is gebonden aan één gemeente (ADR-0012, ADR-0020). */
export class TeamOpslag implements TeamsLezer {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async lidmaatschappenVan(gemeente: GemeenteId, medewerker: string): Promise<Lidmaatschap[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('teamlid')
      .select(['team', 'rol'])
      .where('medewerker', '=', medewerker)
      .execute();
    return rijen.flatMap((rij) => (isTeamrol(rij.rol) ? [{ team: rij.team, rol: rij.rol }] : []));
  }
}

function mijnTeamsIn(trx: Transaction<Schema>, gemeente: GemeenteId): MijnTeamsopslag {
  return {
    lidmaatschappenVan: async (medewerker) => {
      const rijen = await trx
        .selectFrom('teamlid')
        .select(['team', 'rol'])
        .where('medewerker', '=', medewerker)
        .execute();
      return rijen.flatMap((rij) => (isTeamrol(rij.rol) ? [{ team: rij.team, rol: rij.rol }] : []));
    },
    teams: async (ids) => {
      if (ids.length === 0) return [];
      return trx.selectFrom('team').select(['id', 'naam']).where('id', 'in', ids).execute();
    },
    verdeelregels: (team) => regelversies(trx, team),
    teamsMetTeamleider: () => teamsMetTeamleider(trx, 'wmo'),
    ledenVan: async (teams) => {
      if (teams.length === 0) return [];
      // Een lid zonder rij in `medewerker` heeft geen naam (ADR-0034; geen foreign key, migratie 0020).
      const rijen = await trx
        .selectFrom('teamlid')
        .leftJoin('medewerker', 'medewerker.id', 'teamlid.medewerker')
        .select(['teamlid.team', 'teamlid.medewerker', 'teamlid.rol', 'medewerker.weergavenaam'])
        .where('teamlid.team', 'in', teams)
        .execute();
      return rijen.map((rij) => ({
        team: rij.team,
        medewerker: rij.medewerker,
        rol: parseTeamrol(rij.rol),
        naam: rij.weergavenaam,
      }));
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

/**
 * De eigen teams met hun leden en namen (ADR-0034): lezen en de auditregels in één transactie in de database van
 * de gemeente uit het token. Alleen lezen, dus zonder lock (ADR-0033 gaat over schrijven).
 */
export class MijnTeamsOpslag implements MijnTeamstransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: MijnTeamsopslag) => Promise<T>): Promise<T> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute((trx) => werk(mijnTeamsIn(trx, gemeente)));
  }
}
