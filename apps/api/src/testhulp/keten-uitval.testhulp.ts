import { type Kysely, sql } from 'kysely';
import type {
  AangenomenBericht,
  Aanbieding,
  BerichtVoorDeKeten,
  Keten,
} from '../berichtenverkeer/application/keten.js';
import type { Schema } from '../database/schema.js';
import type { GemeenteId } from '../gemeente/gemeente.js';

/**
 * Een keten die het bericht aanneemt, waarna de verbinding van de verzender wegvalt vóór hij dat opslaat (AUD-044). Dat gebeurt echt: postgres
 * sluit de verbinding die het slot op dit bericht heeft. Alleen die, dus een verzender die ernaast draait merkt er niets van (LES-0011).
 */
export class KetenMetUitval implements Keten {
  /** De berichtidentificaties die de keten aannam. */
  readonly aangenomen: string[] = [];

  constructor(
    private readonly keten: Keten,
    private readonly beheer: Kysely<Schema>,
    private readonly slot: (bericht: string) => string,
  ) {}

  async biedAan(gemeente: GemeenteId, bericht: BerichtVoorDeKeten): Promise<Aanbieding> {
    const uitkomst = await this.keten.biedAan(gemeente, bericht);
    this.aangenomen.push(bericht.identificatie);
    const { rows } = await sql<{ gesloten: boolean }>`
      select pg_terminate_backend(pid) as gesloten from pg_locks
      where locktype = 'advisory' and granted and database = (select oid from pg_database where datname = current_database())
        and (classid::bigint << 32 | objid::bigint) = hashtextextended(${this.slot(bericht.id)}, 0)`.execute(
      this.beheer,
    );
    if (rows.length !== 1 || !rows[0]?.gesloten)
      throw new Error('Geen verbinding met het slot op dit bericht gevonden');
    return uitkomst;
  }

  haalRetourOp(gemeente: GemeenteId, bericht: AangenomenBericht): Promise<string | undefined> {
    return this.keten.haalRetourOp(gemeente, bericht);
  }
}
