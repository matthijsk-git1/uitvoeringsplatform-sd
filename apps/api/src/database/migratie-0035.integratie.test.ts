import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0035 from './migraties/0035-reden-bij-taakafhandeling.js';
import type { Schema } from './schema.js';

// Migratie 0035 (R-033; ADR-0038, aanvulling 2026-12-20): de reden bij een taakafhandeling. Dat up herhaalbaar is en
// down de kolom weghaalt (LES-0014), en wat de check afdwingt. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011). Wat de use case ermee doet: `wmo-aanvraag/beschikking.integratie.test.ts`.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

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

const kolommen = async (trx: Transaction<Schema>) =>
  (
    await sql<{ kolom: string }>`
      select column_name as kolom from information_schema.columns
      where table_schema = current_schema() and table_name = 'taakafhandeling' order by column_name`.execute(trx)
  ).rows.map((r) => r.kolom);

const checks = async (trx: Transaction<Schema>) =>
  (
    await sql<{ naam: string }>`
      select conname as naam from pg_constraint
      where conrelid = 'taakafhandeling'::regclass and contype = 'c' order by conname`.execute(trx)
  ).rows.map((r) => r.naam);

/** Voegt een afhandeling toe bij een taak die niet bestaat: de check gaat voor de verwijzing naar de taak. */
const voegToe = (trx: Transaction<Schema>, reden: string | null) =>
  sql`insert into taakafhandeling (taak, afgehandeld_door, tijdstip, reden)
      values ('00000000-0000-4000-8000-000000000000', 'C-15', now(), ${reden})`
    .execute(trx)
    .then(
      () => '',
      (fout: unknown) => String(fout),
    );

describe('migratie 0035: de reden bij een taakafhandeling', () => {
  it('up mag twee keer; down haalt de kolom en de check weg en mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await kolommen(trx)).toContain('reden');
      await m0035.up(trx);
      await m0035.up(trx);
      expect(await kolommen(trx)).toContain('reden');
      expect(await checks(trx)).toContain('taakafhandeling_reden_geldig');

      await m0035.down(trx);
      await m0035.down(trx);
      expect(await kolommen(trx)).not.toContain('reden');
      expect(await checks(trx)).not.toContain('taakafhandeling_reden_geldig');

      await m0035.up(trx);
      expect(await kolommen(trx)).toContain('reden');
      expect(await checks(trx)).toContain('taakafhandeling_reden_geldig');
    });
  });

  // Eén toevoeging per transactie: na een geweigerde opdracht neemt postgres in die transactie niets meer aan.
  it.each([
    ['een lege reden', ''],
    ['een reden van alleen spaties', '   '],
    ['een reden van 501 tekens', 'a'.repeat(501)],
  ])('de check weigert %s', async (_naam, reden) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await voegToe(trx, reden)).toMatch(/taakafhandeling_reden_geldig/);
    });
  });

  it.each([
    ['geen reden', null],
    ['een reden van 500 tekens', 'a'.repeat(500)],
  ])('de check laat %s door (de taak zelf bestaat hier niet)', async (_naam, reden) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await voegToe(trx, reden)).not.toMatch(/taakafhandeling_reden_geldig/);
    });
  });
});
