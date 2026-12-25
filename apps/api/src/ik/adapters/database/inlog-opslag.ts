import { type AuditRegel, auditrij } from '../../../audit/audittrail.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Inlogopslag } from '../../application/inlog-vastleggen.js';

/** De eerste inlog van een medewerker in de database van de eigen gemeente (AUD-018, migratie 0070). */
export class InlogOpslag implements Inlogopslag {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async legEersteInlogVast(gemeente: GemeenteId, medewerker: string, regel: AuditRegel): Promise<void> {
    const db = this.#databases.voor(gemeente);
    // Bijna elke inlog is niet de eerste: dan geen transactie die schrijft.
    const bekend = await db
      .selectFrom('ooit_ingelogd')
      .select('medewerker')
      .where('medewerker', '=', medewerker)
      .executeTakeFirst();
    if (bekend !== undefined) return;
    await db.transaction().execute(async (trx) => {
      // Twee inlogs tegelijk: de tweede wacht op de eerste, voegt niets toe en schrijft geen auditregel.
      const toegevoegd = await trx
        .insertInto('ooit_ingelogd')
        .values({ medewerker })
        .onConflict((oc) => oc.doNothing())
        .executeTakeFirst();
      if (toegevoegd.numInsertedOrUpdatedRows === 1n) {
        await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
      }
    });
  }
}
