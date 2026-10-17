import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { TeamsLezer } from '../../application/poorten.js';
import { type Lidmaatschap, parseTeamrol } from '../../domain/team.js';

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
    return rijen.map((rij) => ({ team: rij.team, rol: parseTeamrol(rij.rol) }));
  }
}
