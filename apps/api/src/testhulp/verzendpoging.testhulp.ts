import { sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';

/**
 * Geeft elke poging zonder uitkomst er een, in deze transactie. Migratie 0072 gaat anders niet terug, en in een gedeelde database kan er altijd
 * een staan: van een test met uitval, of van een verzender die net bezig is (LES-0011). De tabellen gaan op slot, zodat er geen bij komt.
 */
export async function geefPogingenEenUitkomst(trx: Transaction<Schema>): Promise<void> {
  await sql`lock table verzendpoging, jeugdverzendpoging in exclusive mode`.execute(trx);
  for (const tabel of ['verzendpoging', 'jeugdverzendpoging'] as const) {
    await trx.updateTable(tabel).set({ uitkomst: 'transportfout' }).where('uitkomst', '=', 'onbekend').execute();
  }
}
