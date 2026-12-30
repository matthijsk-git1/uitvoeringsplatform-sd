import type { RolInTeam } from '../../../autorisatie/domain/teamrollen.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Gebruiksopslag } from '../../application/gebruik-tellen.js';
import type { Teller } from '../../domain/gebruik.js';

/** De tellers in de database van de eigen gemeente (R-087, migratie 0128). */
export class GebruikOpslag implements Gebruiksopslag {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async staatAan(gemeente: GemeenteId): Promise<boolean> {
    const rij = await this.#databases
      .voor(gemeente)
      .selectFrom('gemeente_instelling')
      .select('gebruik_tellen')
      .executeTakeFirst();
    return rij?.gebruik_tellen ?? false;
  }

  async medewerkersMet(gemeente: GemeenteId, rol: RolInTeam): Promise<number> {
    const { aantal } = await this.#databases
      .voor(gemeente)
      .selectFrom('teamlid')
      .innerJoin('ooit_ingelogd', 'ooit_ingelogd.medewerker', 'teamlid.medewerker')
      .select((eb) => eb.fn.count<string>('teamlid.medewerker').distinct().as('aantal'))
      .where('teamlid.rol', '=', rol)
      .executeTakeFirstOrThrow();
    return Number(aantal);
  }

  async telOp(
    gemeente: GemeenteId,
    { soort, onderwerp, bij }: Teller,
    week: Kalenderdatum,
    bewaardVanaf: Kalenderdatum,
  ): Promise<void> {
    const db = this.#databases.voor(gemeente);
    await db
      .insertInto('gebruiksteller')
      .values({ week, soort, onderwerp, bij, aantal: 1 })
      .onConflict((oc) =>
        oc
          .columns(['week', 'soort', 'onderwerp', 'bij'])
          .doUpdateSet((eb) => ({ aantal: eb('gebruiksteller.aantal', '+', 1) })),
      )
      .execute();
    await db.deleteFrom('gebruiksteller').where('week', '<', bewaardVanaf).execute();
  }
}
