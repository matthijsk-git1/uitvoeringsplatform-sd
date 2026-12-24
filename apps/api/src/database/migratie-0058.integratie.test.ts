import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0058 from './migraties/0058-jeugdbesluit-per-post.js';
import type { Schema } from './schema.js';

// Migratie 0058 (R-043 in docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-23): een besluit via het portaal of per post,
// wie een verzending ziet en schrijft, en dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met een besluit via het portaal over de aanvraag `JA-0058`. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdbesluitKlaar(trx, '0058');
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const wijzig = (trx: Transaction<Schema>, kanaal: string, bekendgemaaktOp: string | null) =>
  sql`update jeugdbesluit set kanaal = ${kanaal}, bekendgemaakt_op = ${bekendgemaaktOp} where aanvraag = 'JA-0058'`.execute(
    trx,
  );
const verstuur = (trx: Transaction<Schema>, anders: Record<string, string> = {}) =>
  trx
    .insertInto('jeugdbesluit_verzending')
    .values({
      aanvraag: 'JA-0058',
      verzonden_op: '2027-03-17',
      actor: 'u-proef',
      tijdstip: '2027-03-17T10:00:00Z',
      ...anders,
    })
    .execute();

describe('migratie 0058: een besluit van Jeugd per post', () => {
  it('alleen de app-rol leest en voegt een verzending toe; niemand wijzigt of verwijdert er een', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(rol || '_vlietdorp', 'jeugdbesluit_verzending', p)`.execute(trx);
      expect(rows.map((r) => r.recht).sort()).toEqual(['app insert', 'app select']);
    });
  });

  it('via het portaal met het tijdstip van bekendmaken op de dag van de dagtekening, per post zonder', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = (kanaal: string, op: string | null) => foutVan(trx, () => wijzig(trx, kanaal, op));
      expect(await fout('portaal', '2027-03-15T22:59:00Z')).toBe('');
      expect(await fout('post', null)).toBe('');
      for (const [kanaal, op] of [
        ['portaal', null],
        ['portaal', '2027-03-15T23:00:00Z'],
        ['post', '2027-03-15T10:00:00Z'],
        ['e-mail', null],
      ] as const) {
        expect(await fout(kanaal, op), `${kanaal} ${op}`).toMatch(/kanaal_klopt/);
      }
    });
  });

  it('één verzending per besluit, niet later dan de dag van vastleggen in Nederlandse tijd', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = (anders: Record<string, string>) => foutVan(trx, () => verstuur(trx, anders));
      expect(await fout({ aanvraag: 'JA-onbekend' })).toMatch(/fkey/);
      expect(await fout({ verzonden_op: '2027-03-18' })).toMatch(/niet_in_de_toekomst/);
      expect(await fout({ verzonden_op: '2027-03-18', tijdstip: '2027-03-17T23:30:00Z' })).toBe('');
      await verstuur(trx);
      expect(await fout({})).toMatch(/pkey/);
    });
  });

  it('up mag twee keer en laat een bestaand besluit bij het portaal; down weigert zolang er een per post is', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0058.up(trx);
      await wijzig(trx, 'post', null);
      expect(await foutVan(trx, () => m0058.down(trx))).toContain('er is een besluit per post');
      await wijzig(trx, 'portaal', '2027-03-15T10:00:00Z');
      await m0058.down(trx);
      await m0058.down(trx);
      expect(await foutVan(trx, () => sql`update jeugdbesluit set dagtekening = '2027-03-16'`.execute(trx))).toMatch(
        /dagtekening_klopt/,
      );
      // Het schema van vóór deze migratie, met een besluit erin: zo komt een oude back-up binnen.
      await m0058.up(trx);
      const besluit = await trx.selectFrom('jeugdbesluit').select('kanaal').executeTakeFirstOrThrow();
      expect(besluit.kanaal).toBe('portaal');
    });
  });
});
