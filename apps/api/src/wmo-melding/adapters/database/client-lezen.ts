import type { Kysely, Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { personenopslagIn } from '../../../personen/adapters/database/personen-opslag.js';
import type { PersoonInHetKort } from '../../../personen/application/personenopslag.js';

type Db = Kysely<Schema> | Transaction<Schema>;

/** Het ID van de persoon met de rol cliënt bij de melding (precies één per melding). */
export const cliëntVan = async (db: Db, melding: string): Promise<string | undefined> =>
  (
    await db
      .selectFrom('betrokkenheid')
      .select('persoon')
      .where('melding', '=', melding)
      .where('rol', '=', 'cliënt')
      .executeTakeFirst()
  )?.persoon;

/** Naam en geboortedatum van de cliënt, voor de consulent van de zaak (R-052). De aanroeper toetst eerst de toegang. */
export async function wieIsCliënt(db: Db, melding: string): Promise<PersoonInHetKort | null> {
  const persoon = await cliëntVan(db, melding);
  return persoon === undefined ? null : personenopslagIn(db).wieIs(persoon);
}
