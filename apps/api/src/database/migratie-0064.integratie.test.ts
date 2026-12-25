import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0064 from './migraties/0064-taak-per-aanleiding.js';
import type { Schema } from './schema.js';

// Migratie 0064 (R-032; ADR-0038, aanvulling 2026-12-24; AUD-023): per bericht en aanleiding hoogstens één taak, wat de verzender van
// een afhandeling ziet, en dat up herhaalbaar is en down alleen teruggaat zolang geen bericht twee taken heeft (LES-0014). Als
// beheerrol in een transactie die altijd teruggaat (LES-0011).
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const VERZENDER = 'ketenverzender_vlietdorp';

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
});

afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** Zonder de verwijzingen naar melding en bericht: hier gaat het om de sleutel en de rechten. */
async function zonderVerwijzingen(trx: Transaction<Schema>): Promise<void> {
  await sql`set local session_replication_role = replica`.execute(trx);
}

const voegToe = (trx: Transaction<Schema>, bericht: string, aanleiding: string) =>
  sql`insert into taak (melding, soort, uitgaand_bericht, aanleiding)
    values ('proef-0064', 'retourbericht', ${bericht}, ${aanleiding})`.execute(trx);

/** De fout van een stap in een savepoint, of een lege tekst; de transactie van de test loopt door. */
async function fout(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await stap().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

async function leesbaar(trx: Transaction<Schema>, tabel: string): Promise<string[]> {
  const { rows } = await sql<{ kolom: string }>`
    select attname as kolom from pg_attribute
    where attrelid = ${tabel}::regclass and attnum > 0 and not attisdropped
      and has_column_privilege(${VERZENDER}, attrelid, attnum, 'SELECT')
    order by attname`.execute(trx);
  return rows.map((r) => r.kolom);
}

describe('migratie 0064: een taak per bericht en aanleiding', () => {
  it('twee aanleidingen bij één bericht mogen, twee keer dezelfde niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderVerwijzingen(trx);
      await voegToe(trx, 'UB-proef', 'niet verzonden');
      expect(await fout(trx, () => voegToe(trx, 'UB-proef', 'afgekeurd'))).toBe('');
      expect(await fout(trx, () => voegToe(trx, 'UB-proef', 'niet verzonden'))).toContain(
        'taak_een_per_bericht_en_aanleiding',
      );
    });
  });

  it('de verzender ziet of een taak is afgehandeld, niet door wie, wanneer of waarom', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await leesbaar(trx, 'taakafhandeling')).toEqual(['taak']);
      expect(await leesbaar(trx, 'taak')).toEqual(['aanleiding', 'id', 'soort', 'uitgaand_bericht']);
      const { rows } = await sql<{ mag: boolean }>`
        select has_table_privilege(${VERZENDER}, 'taakafhandeling', 'INSERT, UPDATE, DELETE') as mag`.execute(trx);
      expect(rows).toEqual([{ mag: false }]);
    });
  });

  it('up mag twee keer; down zet de sleutel en de rechten van 0034 terug en mag ook twee keer (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderVerwijzingen(trx);
      // De proefdatabase kan van een andere test al een bericht met twee taken hebben.
      await sql`delete from taakafhandeling where taak in (select id from taak where uitgaand_bericht is not null)`.execute(
        trx,
      );
      await sql`delete from taak where uitgaand_bericht is not null`.execute(trx);
      await m0064.up(trx);
      await m0064.up(trx);
      await m0064.down(trx);
      await m0064.down(trx);
      await voegToe(trx, 'UB-proef', 'niet verzonden');
      expect(await fout(trx, () => voegToe(trx, 'UB-proef', 'afgekeurd'))).toContain('taak_een_per_uitgaand_bericht');
      expect(await leesbaar(trx, 'taakafhandeling')).toEqual([]);
      expect(await leesbaar(trx, 'taak')).toEqual(['id', 'soort', 'uitgaand_bericht']);
    });
  });

  it('down weigert zolang een bericht twee taken heeft: er verdwijnt niets stil', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderVerwijzingen(trx);
      await voegToe(trx, 'UB-proef', 'niet verzonden');
      await voegToe(trx, 'UB-proef', 'afgekeurd');
      expect(await fout(trx, () => m0064.down(trx))).toContain('er is een bericht met twee taken');
    });
  });
});
