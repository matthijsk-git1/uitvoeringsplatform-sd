import { sql } from 'kysely';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Registerbron, Registerstand, Registerverklaring } from '../../application/vernietigingsregister.js';

// De verklaringen en de wachtende objecten voor het vernietigingsregister (R-036; ADR-0041, aanvulling 2026-12-24), als de
// rol vernietiger_<gemeente>. to_jsonb schrijft een tijdstip met microseconden; een Date van JavaScript zou die weglaten.
//
// Het lezen van de database en het schrijven van het register gebeurt achter een advisory lock: anders schrijft een run die
// eerder las, over het register van een run die later vernietigde.

const LOCK = 'vernietigingsregister';

export class DatabaseRegisterbron implements Registerbron {
  readonly #databases: Pick<GemeenteDatabases, 'voor'>;

  constructor(databases: Pick<GemeenteDatabases, 'voor'>) {
    this.#databases = databases;
  }

  async omDeBeurt<T>(gemeente: GemeenteId, werk: (lees: () => Promise<Registerstand>) => Promise<T>): Promise<T> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        await sql`select pg_advisory_xact_lock(hashtext(${LOCK}))`.execute(trx);
        return werk(async () => {
          const { rows } = await sql<{
            verklaringen: Registerverklaring[];
            objecten: { zaak: string; objectsleutel: string }[];
          }>`
            select
              (select coalesce(jsonb_agg(to_jsonb(v) order by v.zaak), '[]') from vernietigingsverklaring v) as verklaringen,
              (select coalesce(jsonb_agg(to_jsonb(o) order by o.zaak, o.objectsleutel), '[]')
                from te_vernietigen_object o) as objecten`.execute(trx);
          const [stand] = rows;
          if (stand === undefined) throw new Error('De database gaf geen stand voor het vernietigingsregister');
          return stand;
        });
      });
  }
}
