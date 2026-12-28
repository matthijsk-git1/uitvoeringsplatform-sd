import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

/**
 * Een slot op één bericht in de uitgaande wachtrij, tot het einde van de transactie. Heeft een ander het, dan is het antwoord false; met
 * `wacht` wacht postgres tot het vrij is, hoogstens de `lock_timeout` van de verbinding (ADR-0033).
 */
export async function neemSlot(trx: Transaction<Schema>, naam: string, wacht: boolean): Promise<boolean> {
  if (wacht) {
    await sql`select pg_advisory_xact_lock(hashtextextended(${naam}, 0))`.execute(trx);
    return true;
  }
  const { rows } = await sql<{ slot: boolean }>`
    select pg_try_advisory_xact_lock(hashtextextended(${naam}, 0)) as slot`.execute(trx);
  return rows[0]?.slot ?? false;
}
