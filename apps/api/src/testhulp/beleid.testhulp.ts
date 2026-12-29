import { sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';
import * as m0124 from '../database/migraties/0124-beleid-voorstellen.js';

/**
 * Draait migratie 0124 terug in een transactie die altijd teruggaat. Een andere test kan een aanvraagtermijn hebben laten vervallen, en dan weigert terug
 * (LES-0011).
 */
export async function beleidsvoorstellenTerug(trx: Transaction<Schema>): Promise<void> {
  await sql`alter table parameter disable trigger user`.execute(trx);
  await sql`delete from parameter where vervalt`.execute(trx);
  await sql`alter table parameter enable trigger user`.execute(trx);
  await m0124.down(trx);
}
