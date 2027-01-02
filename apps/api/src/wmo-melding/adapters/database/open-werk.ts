import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { heeftOpenTaak } from './open-taak.js';
import { isGesloten } from './zaakeinde.js';

/**
 * Het open werk van een consulent in een team van de Wmo (R-023, BH8; ADR-0042, optie 4A): de meldingen in het team,
 * aan hem toegewezen, die niet zijn afgerond of gesloten, of nog een open taak hebben (ADR-0038, optie 6A). Voor het beheer, als
 * teambeheer_<gemeente>: die rol leest van een taak alleen het ID, de melding, de soort en het moment van ontstaan, en van de
 * afhandeling de taak (migraties 0036 en 0081).
 */
export async function wmoOpenWerk(trx: Transaction<Schema>, team: string, medewerker: string): Promise<number> {
  const rij = await trx
    .selectFrom('melding')
    .select((eb) => eb.fn.countAll<string>().as('aantal'))
    .where('team', '=', team)
    .where('toegewezen_aan', '=', medewerker)
    .where((eb) =>
      eb.or([eb.and([eb('status', '<>', 'afgerond'), eb.not(isGesloten('melding.id'))]), heeftOpenTaak(eb)]),
    )
    .executeTakeFirst();
  return Number(rij?.aantal ?? 0);
}
