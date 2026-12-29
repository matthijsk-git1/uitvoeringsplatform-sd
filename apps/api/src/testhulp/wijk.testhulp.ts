import { type Kysely, sql } from 'kysely';

// Een adres in een wijk leggen en die wijk aan een team koppelen (R-081 en R-082), en na de test weer wat er stond. Ook voor de acceptatietests
// (tests/drivers): Node draait dit bestand daar zonder build, dus het importeert niets uit de API.

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- de acceptatietests kennen een eigen, kleiner schema
type Database = Kysely<any>;

/** Zo heet een wijk die een test toevoegt. */
export const NAAM_VAN_DE_PROEFWIJK = 'Proefwijk (synthetisch)';

export interface Wijkadres {
  readonly postcode: string;
  readonly huisnummer: number;
  readonly wijkcode: string;
}

/** Legt vast bij welk team de wijk vanaf vandaag hoort; zonder team hoort ze bij geen. Geeft het nummer van de vastlegging. */
export async function koppelWijk(db: Database, wijkcode: string, team: string | null): Promise<number> {
  const { rows } = await sql<{
    id: string;
  }>`insert into wijkteam (wijkcode, team) values (${wijkcode}, ${team}) returning id`.execute(db);
  return Number(rows[0]?.id);
}

/**
 * Zet het adres in de tabel met wijken, ook als die er nog niet was. Geeft een functie die alles terugzet: ook de regel in `wijktabel`, die anders blijft
 * staan omdat de tabel alleen groeit. Een melding noemt haar wijk zonder verwijzing, dus die blijft zoals ze is.
 */
export async function zetAdresInWijk(db: Database, adres: Wijkadres): Promise<() => Promise<void>> {
  const { postcode, huisnummer, wijkcode } = adres;
  const zet = (trx: Database, wijk: string, buurt: string) =>
    sql`insert into adreswijk (postcode, huisnummer, wijkcode, buurtcode) values (${postcode}, ${huisnummer}, ${wijk}, ${buurt})
      on conflict (postcode, huisnummer) do update set wijkcode = excluded.wijkcode, buurtcode = excluded.buurtcode`.execute(
      trx,
    );
  const [stond, nieuweWijk, nieuweTabel] = await db.transaction().execute(async (trx) => {
    const eerst = await sql<{ wijkcode: string; buurtcode: string }>`select wijkcode, buurtcode from adreswijk
      where postcode = ${postcode} and huisnummer = ${huisnummer}`.execute(trx);
    const wijk = await sql`insert into wijk (code, naam) values (${wijkcode}, ${NAAM_VAN_DE_PROEFWIJK})
      on conflict do nothing returning code`.execute(trx);
    await zet(trx, wijkcode, `${wijkcode}01`);
    const tabel = await sql<{ id: string }>`insert into wijktabel (peildatum, adressen)
      select '2026-08-01', 1 where not exists (select from wijktabel) returning id`.execute(trx);
    return [eerst.rows[0], wijk.rows.length > 0, tabel.rows[0]?.id] as const;
  });
  return () =>
    db.transaction().execute(async (trx) => {
      if (stond === undefined)
        await sql`delete from adreswijk where postcode = ${postcode} and huisnummer = ${huisnummer}`.execute(trx);
      else await zet(trx, stond.wijkcode, stond.buurtcode);
      if (nieuweWijk) await sql`delete from wijk where code = ${wijkcode}`.execute(trx);
      if (nieuweTabel === undefined) return;
      await sql`alter table wijktabel disable trigger user`.execute(trx);
      await sql`delete from wijktabel where id = ${nieuweTabel}`.execute(trx);
      await sql`alter table wijktabel enable trigger user`.execute(trx);
    });
}
