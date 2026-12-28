import { sql } from 'kysely';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Normenopslag, Normentransactie } from '../../application/normen-bijwerken.js';
import { leesParameters, voegParametersToe } from './parameters.js';

/** De landelijke bedragen lezen en toevoegen als beheerrol (ADR-0048, optie 2A). */
export class NormenOpslag implements Normenopslag {
  constructor(private readonly databases: Pick<GemeenteDatabases, 'voor'>) {}

  transactie<T>(gemeente: GemeenteId, alleenLezen: boolean, werk: (t: Normentransactie) => Promise<T>): Promise<T> {
    return this.databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        if (alleenLezen) await sql`set transaction isolation level repeatable read, read only`.execute(trx);
        // Twee keer tegelijk uitvoeren geeft zo niet twee keer dezelfde rij. Wie leest, gaat door.
        else await sql`lock table parameter in share row exclusive mode`.execute(trx);
        return werk({ staand: () => leesParameters(trx), voegToe: (rijen) => voegParametersToe(trx, rijen) });
      });
  }
}
