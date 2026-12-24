import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { TAAKSOORTEN } from '../../domain/taak.js';

/**
 * Het open werk van een consulent in een team van de Wmo (R-023, BH8; ADR-0042, optie 4A): de meldingen in het team,
 * aan hem toegewezen, die niet zijn afgerond of nog een open taak hebben (ADR-0038, optie 6A). Voor het beheer, als
 * teambeheer_<gemeente>: die rol leest van een taak alleen het ID, de melding en de soort, en van de afhandeling de taak
 * (migratie 0036).
 */
export async function wmoOpenWerk(trx: Transaction<Schema>, team: string, medewerker: string): Promise<number> {
  const rij = await trx
    .selectFrom('melding')
    .select((eb) => eb.fn.countAll<string>().as('aantal'))
    .where('team', '=', team)
    .where('toegewezen_aan', '=', medewerker)
    .where((eb) =>
      eb.or([
        eb('status', '<>', 'afgerond'),
        eb.exists(
          eb
            .selectFrom('taak')
            .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
            .select('taak.id')
            .whereRef('taak.melding', '=', 'melding.id')
            .where('taakafhandeling.taak', 'is', null)
            .where('taak.soort', 'in', TAAKSOORTEN),
        ),
      ]),
    )
    .executeTakeFirst();
  return Number(rij?.aantal ?? 0);
}
