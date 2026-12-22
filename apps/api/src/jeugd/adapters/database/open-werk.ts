import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

/**
 * Het open werk van een jeugdconsulent in een Jeugdteam (R-023, BH8; ADR-0042, optie 4A): de aanvragen van het team die nu aan
 * hem zijn toegewezen. Een aanvraag blijft open tot het dossier sluit (R-046, stap J9). Voor het beheer, als
 * teambeheer_<gemeente>: die rol leest van een aanvraag alleen het nummer en het team, en van een toewijzing ook de consulent
 * (migratie 0046).
 */
export async function jeugdOpenWerk(trx: Transaction<Schema>, team: string, medewerker: string): Promise<number> {
  const rij = await trx
    .selectFrom('jeugdaanvraag as a')
    .innerJoin('jeugdtoewijzing as t', 't.aanvraag', 'a.id')
    .select((eb) => eb.fn.countAll<string>().as('aantal'))
    .where('a.team', '=', team)
    .where('t.consulent', '=', medewerker)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom('jeugdtoewijzing as later')
            .select('later.nummer')
            .whereRef('later.aanvraag', '=', 't.aanvraag')
            .whereRef('later.nummer', '>', 't.nummer'),
        ),
      ),
    )
    .executeTakeFirst();
  return Number(rij?.aantal ?? 0);
}
