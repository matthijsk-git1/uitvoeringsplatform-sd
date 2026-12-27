import type { Kysely } from 'kysely';
import type { Schema } from '../../../database/schema.js';

/** Per melding de laatst verstrekte versie van het verslag (R-013); een melding zonder verstrekt verslag staat er niet in. */
export async function laatsteVerslagversies(
  db: Kysely<Schema>,
  meldingen: readonly string[],
): Promise<ReadonlyMap<string, number>> {
  if (meldingen.length === 0) return new Map();
  const rijen = await db
    .selectFrom('verslagversie')
    .innerJoin('verslag', 'verslag.id', 'verslagversie.verslag')
    .select(['verslag.melding', (eb) => eb.fn.max('verslagversie.versie').as('versie')])
    .where('verslag.melding', 'in', meldingen)
    .groupBy('verslag.melding')
    .execute();
  return new Map(rijen.map((r) => [r.melding, r.versie]));
}
