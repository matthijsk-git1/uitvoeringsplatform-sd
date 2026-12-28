import type { Transaction } from 'kysely';
import { periodenPer, PRODUCTKOLOMMEN } from '../../../berichtenverkeer/adapters/database/productrijen.js';
import type { Productperiode } from '../../../berichtenverkeer/domain/aanbod.js';
import type { Schema } from '../../../database/schema.js';

// De producten van de aanbieders van Jeugd (R-043 en R-044; R-075 van wmo-melding; migratie 0119). Wat er op een dag geldt, rekent het domein uit, niet
// de database.

/** Per aanbieder wat er wanneer geldt bij deze voorziening. */
export async function leesProductenPerAanbieder(
  trx: Transaction<Schema>,
  voorziening: string,
): Promise<ReadonlyMap<string, readonly Productperiode[]>> {
  const rijen = await trx
    .selectFrom('jeugdproduct')
    .select(PRODUCTKOLOMMEN)
    .where('voorziening', '=', voorziening)
    .execute();
  return periodenPer(rijen, (rij) => rij.aanbieder);
}
