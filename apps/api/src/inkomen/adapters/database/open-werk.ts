import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

/**
 * Ligt er bij Inkomen nog werk van deze consulent in dit team (R-023, BH8; ADR-0042, optie 4A)? 1 of 0, nooit het aantal. Voor het beheer, als
 * teambeheer_<gemeente>: die rol leest alleen de view, en geen tabel van Inkomen (ADR-0050; migratie 0092). Een aanvraag blijft open; sluiten komt met
 * stap I9 (R-071).
 */
export async function inkomenOpenWerk(trx: Transaction<Schema>, team: string, medewerker: string): Promise<number> {
  const rij = await trx
    .selectFrom('inkomen_open_werk')
    .select('team')
    .where('team', '=', team)
    .where('consulent', '=', medewerker)
    .executeTakeFirst();
  return rij === undefined ? 0 : 1;
}
