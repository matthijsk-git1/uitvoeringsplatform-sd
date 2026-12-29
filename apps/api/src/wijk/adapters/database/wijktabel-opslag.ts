import { type Kysely, sql, type Transaction } from 'kysely';
import type { Doel } from '../../../autorisatie/domain/doel.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Wijktabelopslag, Wijktabeltransactie } from '../../application/wijktabel-inlezen.js';
import { type Gevonden, wijkOfNiets, type Zoekadres } from '../../domain/wijk.js';
import type { StaandeWijktabel, Wijktabel } from '../../domain/wijktabel.js';

// De tabellen `wijk`, `adreswijk` en `wijktabel` (R-081; migratie 0125). De app-rol leest; het commando `wijken` vervangt, met de beheerrol.

type Db = Kysely<Schema> | Transaction<Schema>;

const DOEL: Doel = 'inrichting beheren';

/** Hoeveel adressen er per opdracht in gaan; een grote gemeente heeft er honderdduizenden. */
const PER_KEER = 10_000;

/** De wijk bij dit adres. Zonder ingelezen tabel weet niemand of het adres bestaat; dat is een andere uitkomst. */
export async function wijkBij(db: Db, adres: Zoekadres): Promise<Gevonden> {
  const rij = await db
    .selectFrom('adreswijk')
    .select('wijkcode')
    .where('postcode', '=', adres.postcode)
    .where('huisnummer', '=', adres.huisnummer)
    .executeTakeFirst();
  return wijkOfNiets(rij?.wijkcode);
}

export const heeftWijktabel = async (db: Db): Promise<boolean> =>
  (await db.selectFrom('wijktabel').select('id').limit(1).executeTakeFirst()) !== undefined;

async function staand(trx: Transaction<Schema>): Promise<StaandeWijktabel> {
  const laatste = await trx
    .selectFrom('wijktabel')
    .select('peildatum')
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirst();
  const adressen = await trx
    .selectFrom('adreswijk')
    .select(['postcode', 'huisnummer', 'wijkcode', 'buurtcode'])
    .execute();
  const wijken = await trx.selectFrom('wijk').select(['code', 'naam', 'vervallen']).orderBy('code').execute();
  return { peildatum: laatste === undefined ? null : kalenderdatum(laatste.peildatum), adressen, wijken };
}

async function vervang(trx: Transaction<Schema>, gemeente: GemeenteId, tabel: Wijktabel): Promise<void> {
  await trx.deleteFrom('adreswijk').execute();
  await trx
    .updateTable('wijk')
    .set({ vervallen: true })
    .where(
      'code',
      'not in',
      tabel.wijken.map((w) => w.code),
    )
    .execute();
  await trx
    .insertInto('wijk')
    .values(tabel.wijken.map((w) => ({ code: w.code, naam: w.naam, vervallen: false })))
    .onConflict((oc) =>
      oc
        .column('code')
        .doUpdateSet((eb) => ({ naam: eb.ref('excluded.naam'), vervallen: eb.ref('excluded.vervallen') })),
    )
    .execute();
  for (let i = 0; i < tabel.adressen.length; i += PER_KEER) {
    const deel = tabel.adressen.slice(i, i + PER_KEER);
    // Eén parameter per kolom: vier per rij zou over de grens van postgres (65.535) gaan.
    await sql`insert into adreswijk (postcode, huisnummer, wijkcode, buurtcode)
      select * from unnest(${deel.map((a) => a.postcode)}::text[], ${deel.map((a) => a.huisnummer)}::int[],
        ${deel.map((a) => a.wijkcode)}::text[], ${deel.map((a) => a.buurtcode)}::text[])`.execute(trx);
  }
  await trx.insertInto('wijktabel').values({ peildatum: tabel.peildatum, adressen: tabel.adressen.length }).execute();
  // Als actor de databaserol, zoals bij vernietigen en herstel; nooit een naam.
  await sql`insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values (${gemeente}, current_user, 'beheer', 'inlezen', 'wijktabel', ${tabel.peildatum}, ${DOEL})`.execute(trx);
}

export class WijktabelOpslag implements Wijktabelopslag {
  constructor(private readonly databases: Pick<GemeenteDatabases, 'voor'>) {}

  /** De gemeentecode uit de instelling; ze staat ook in het bestand van het CBS. Null als de gemeente nog niet is ingericht. */
  async gemeentecode(gemeente: GemeenteId): Promise<string | null> {
    const rij = await this.databases
      .voor(gemeente)
      .selectFrom('gemeente_instelling')
      .select('gemeentecode')
      .executeTakeFirst();
    return rij?.gemeentecode ?? null;
  }

  transactie<T>(gemeente: GemeenteId, alleenLezen: boolean, werk: (t: Wijktabeltransactie) => Promise<T>): Promise<T> {
    return this.databases
      .voor(gemeente)
      .transaction()
      .execute(async (trx) => {
        if (alleenLezen) await sql`set transaction isolation level repeatable read, read only`.execute(trx);
        // Twee keer tegelijk inlezen gaat na elkaar. Wie een adres opzoekt, gaat door.
        else await sql`lock table wijktabel in share row exclusive mode`.execute(trx);
        return werk({ staand: () => staand(trx), vervang: (tabel) => vervang(trx, gemeente, tabel) });
      });
  }
}
