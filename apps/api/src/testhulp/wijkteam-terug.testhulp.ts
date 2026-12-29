import { sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';
import * as m0126 from '../database/migraties/0126-wijk-bij-team.js';

/**
 * Draait migratie 0126 terug in een transactie die altijd teruggaat. Een andere test kan een wijk aan een team hebben gekoppeld, en dan weigert terug
 * (LES-0011).
 */
export async function wijkteamTerug(trx: Transaction<Schema>): Promise<void> {
  for (const tabel of ['melding', 'wijkteam'])
    await sql`alter table ${sql.table(tabel)} disable trigger user`.execute(trx);
  await sql`update melding set wijkteam = null where wijkteam is not null`.execute(trx);
  await sql`delete from wijkteam`.execute(trx);
  for (const tabel of ['melding', 'wijkteam'])
    await sql`alter table ${sql.table(tabel)} enable trigger user`.execute(trx);
  await m0126.down(trx);
}

/** Haalt de wijken uit de geschiedenis van de inrichting, voor een oudere migratie die `wijkteam` nog niet kent. Alleen in een transactie die altijd teruggaat. */
export async function vergeetWijkteams(trx: Transaction<Schema>): Promise<void> {
  await sql`set local session_replication_role = replica`.execute(trx);
  await sql`delete from inrichting_geschiedenis where tabel = 'wijkteam'`.execute(trx);
  await sql`set local session_replication_role = origin`.execute(trx);
}
