import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { STANDAARDTEAM } from './migraties/0004-team.js';
import { MigratieGeweigerd } from './migratie-geweigerd.js';
import * as m0018 from './migraties/0018-taak-zonder-eigenaar.js';
// De taak `retourbericht` (migratie 0034) kende 0018 nog niet: die gaat eerst terug.
import * as m0034 from './migraties/0034-taak-retourbericht.js';
import type { Schema } from './schema.js';

// Migratie 0018 (ADR-0029, aanvulling 2026-11-12): de kolommen `taak.eigenaar` en `taak.status` gaan weg, maar
// pas nadat de migratie heeft getoetst dat elke taak met een opgeslagen eigenaar een afgeleide eigenaar heeft.
// De database is al gemigreerd. De test zet daarom in één transactie als beheerrol de stand van vóór 0018 terug
// (down), legt er eigen rijen naast en draait up; aan het eind gaat de hele transactie terug. Zo blijft de
// gedeelde database zoals hij was (LES-0011). Synthetische ID's.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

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

/** Voert de stappen uit in een transactie die altijd teruggaat. */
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
    await sql<{ column_name: string }>`select column_name from information_schema.columns
      where table_schema = current_schema() and table_name = 'taak' order by column_name`.execute(trx)
  ).rows.map((r) => r.column_name);

const indexen = async (trx: Transaction<Schema>) =>
  (
    await sql<{ indexname: string }>`select indexname from pg_indexes
      where schemaname = current_schema() and tablename = 'taak' order by indexname`.execute(trx)
  ).rows.map((r) => r.indexname);

async function meldingMet(trx: Transaction<Schema>, naam: string, toegewezenAan: string | null): Promise<void> {
  await sql`insert into melding (id, meldingsdatum, toegewezen_aan, status, team)
    values (${id(naam)}, '2026-11-02', ${toegewezenAan}, 'nieuw', ${STANDAARDTEAM})`.execute(trx);
}

async function overdrachttaak(trx: Transaction<Schema>, naam: string, melding: string, eigenaar: string) {
  await sql`insert into taak (id, soort, melding, eigenaar, status)
    values (${id(naam)}, 'overdracht', ${id(melding)}, ${eigenaar}, 'open')`.execute(trx);
}

describe('migratie 0018: taak zonder opgeslagen eigenaar en status', () => {
  it("een taak waarvan de melding geen toewijzing heeft: de migratie faalt met de interne ID's en niets verandert", async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0034.down(trx);
      await m0018.down(trx);
      await meldingMet(trx, 'M-zonder', null);
      await overdrachttaak(trx, 'T-zonder', 'M-zonder', 'C-15');
      const voor = { kolommen: await kolommen(trx), indexen: await indexen(trx) };
      expect(voor.kolommen).toEqual(expect.arrayContaining(['eigenaar', 'status']));
      expect(voor.indexen).toContain('taak_eigenaar');

      await sql`savepoint voor_0018`.execute(trx);
      const fout = await m0018.up(trx).then(
        () => undefined,
        (f: unknown) => f,
      );
      await sql`rollback to savepoint voor_0018`.execute(trx);

      expect(fout).toBeInstanceOf(MigratieGeweigerd);
      expect((fout as Error).message).toContain(id('T-zonder'));
      expect((fout as Error).message).toContain(id('M-zonder'));
      expect((fout as Error).message).toMatch(/geen toewijzing/);
      expect((fout as Error).message).not.toContain('C-15');
      expect({ kolommen: await kolommen(trx), indexen: await indexen(trx) }).toEqual(voor);
      const rij = await sql<{ eigenaar: string; status: string }>`select eigenaar, status from taak
        where id = ${id('T-zonder')}`.execute(trx);
      expect(rij.rows).toEqual([{ eigenaar: 'C-15', status: 'open' }]);
    });
  });

  it('geldige rijen: een afwijkende opgeslagen eigenaar wordt geteld, daarna zijn de kolommen en de index weg', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0034.down(trx);
      await m0018.down(trx);
      const afwijkendVoor = (await m0018.controleerEigenaren(trx)).afwijkend;
      await meldingMet(trx, 'M-met', 'C-20');
      // Na een tweede herverdeling wijkt de opgeslagen eigenaar af van de afgeleide: verwacht, alleen geteld.
      await overdrachttaak(trx, 'T-gelijk', 'M-met', 'C-20');
      await overdrachttaak(trx, 'T-anders', 'M-met', 'C-15');

      expect(await m0018.controleerEigenaren(trx)).toEqual({ afwijkend: afwijkendVoor + 1 });

      await m0018.up(trx);

      const na = await kolommen(trx);
      expect(na).not.toContain('eigenaar');
      expect(na).not.toContain('status');
      expect(await indexen(trx)).not.toContain('taak_eigenaar');
      const taken = await sql<{ id: string; soort: string }>`select id, soort from taak
        where melding = ${id('M-met')} order by id`.execute(trx);
      expect(taken.rows).toEqual([
        { id: id('T-anders'), soort: 'overdracht' },
        { id: id('T-gelijk'), soort: 'overdracht' },
      ]);
      // Een nieuwe taak overdracht kan zonder eigenaar en status.
      await sql`insert into taak (soort, melding) values ('overdracht', ${id('M-met')})`.execute(trx);
    });
  });
});
