import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0073 from './migraties/0073-jeugdbesluit-terugsturen.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0073 (R-043 van jeugd; ADR-0042, aanvulling 2026-12-25; AUD-066): wie een terugsturing ziet en schrijft, wat er in mag, en dat
// up en down herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `JA-0073` en één aanbieding: versie 1 van het concept, met beoordeling 1. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdaanvraagKlaar(trx, '0073');
      await sql`insert into jeugdbesluitconcept (aanvraag, versie, actor, tijdstip)
        values ('JA-0073', 1, 'u-jasmijn', '2027-03-15T10:00:00Z')`.execute(trx);
      await sql`insert into jeugdbeoordeling (aanvraag, versie, hulpvraag, problemen, nodige_hulp, eigen_mogelijkheden,
          andere_wet, betrokkenheid_kind, verantwoordelijke, actor, tijdstip)
        values ('JA-0073', 1, 'x', 'x', 'x', 'x', 'x', 'x', 'jeugdprofessional', 'u-jasmijn', '2027-03-15T10:00:00Z')`.execute(
        trx,
      );
      await sql`insert into jeugdaanbieding (aanvraag, concept, beoordeling, actor, tijdstip)
        values ('JA-0073', 1, 1, 'u-jasmijn', '2027-03-15T10:01:00Z')`.execute(trx);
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

const TERUG = {
  aanvraag: 'JA-0073',
  concept: 1,
  beoordeling: 1,
  reden: 'Synthetische reden',
  actor: 'u-jamila',
  tijdstip: '2027-03-15T11:00:00Z',
};
const stuurTerug = (trx: Transaction<Schema>, anders: Partial<typeof TERUG> = {}) =>
  trx
    .insertInto('jeugdterugsturing')
    .values({ ...TERUG, ...anders })
    .execute();

describe('migratie 0073: een jeugdbesluit terugsturen', () => {
  it('alleen de app-rol leest en voegt toe; niemand wijzigt of verwijdert er een', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(rol || '_vlietdorp', 'jeugdterugsturing', p)`.execute(trx);
      expect(rows.map((r) => r.recht).sort()).toEqual(['app insert', 'app select']);
    });
  });

  it('één per aanbieding, met een reden die niet leeg is en hoogstens 2000 tekens telt', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await foutVan(trx, () => stuurTerug(trx, { concept: 2 }))).toMatch(/aanbieding_bestaat/);
      expect(await foutVan(trx, () => stuurTerug(trx, { reden: ' ' }))).toMatch(/reden_geldig/);
      expect(await foutVan(trx, () => stuurTerug(trx, { reden: 'x'.repeat(2001) }))).toMatch(/reden_geldig/);
      expect(await foutVan(trx, () => stuurTerug(trx, { reden: 'x'.repeat(2000) }))).toBe('');
      await stuurTerug(trx);
      expect(await foutVan(trx, () => stuurTerug(trx))).toMatch(/pkey/);
    });
  });

  it('up mag twee keer; down weigert zolang er iets is teruggestuurd, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await stuurTerug(trx);
      await m0073.up(trx);
      expect(await foutVan(trx, () => m0073.down(trx))).toContain('er is een jeugdbesluit teruggestuurd');
      await trx.deleteFrom('jeugdterugsturing').execute();
      await m0119.down(trx);
      await m0117.down(trx);
      await m0073.down(trx);
      await m0073.down(trx);
      await m0073.up(trx);
      await stuurTerug(trx);
    });
  });
});
