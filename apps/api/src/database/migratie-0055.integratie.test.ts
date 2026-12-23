import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import type { Schema } from './schema.js';

// Migratie 0055 (R-044 in docs/context/jeugd/regels.md; ADR-0044, aanvulling 2026-12-23; dreigingsmodel `jeugd.md` JG-I11): de
// verzender leest de XML over een kind alleen tot de aanbieder het bericht heeft. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const TIJDSTIP = '2027-03-15T10:00:00Z';
const TABEL = 'jeugduitgaandbericht';
const VIEW = 'jeugdberichtinhoud_te_verzenden';

/** Met een toewijzing en het bericht `JU-0055`, nog niet verzonden. */
async function metBericht(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdbesluitKlaar(trx, '0055');
      await trx
        .insertInto('jeugdaanbiedertoewijzing')
        .values({
          id: 'JT-0055',
          aanvraag: 'JA-0055',
          toewijzingsnummer: 550055,
          aanbieder: 'aanbieder-vlietdorp',
          categorie: '45',
          code: 'VJ45',
          toegewezen_op: TIJDSTIP,
          ingangsdatum: '2027-04-01',
          einddatum: '2027-09-30',
          omvang_volume: 2,
          omvang_eenheid: 'uur',
          omvang_frequentie: 'per week',
          reden_niet_via_berichtenverkeer: null,
        })
        .execute();
      await trx
        .insertInto(TABEL)
        .values({
          id: 'JU-0055',
          toewijzing: 'JT-0055',
          identificatie: '550055',
          dagtekening: '2027-03-15',
          aanleiding: 'bekendmaking',
          inhoud: '<synthetisch/>',
          gemaakt_op: TIJDSTIP,
        })
        .execute();
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** Werk als de verzender; daarna weer als de beheerrol. */
async function alsVerzender<T>(trx: Transaction<Schema>, werk: () => Promise<T>): Promise<T> {
  await sql`set local role ketenverzender_vlietdorp`.execute(trx);
  const uitkomst = await werk();
  await sql`reset role`.execute(trx);
  return uitkomst;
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

const poging = (trx: Transaction<Schema>, volgnummer: number, uitkomst: string) =>
  trx
    .insertInto('jeugdverzendpoging')
    .values({ bericht: 'JU-0055', volgnummer, tijdstip: TIJDSTIP, uitkomst })
    .execute();

const teLezen = (trx: Transaction<Schema>) =>
  alsVerzender(trx, async () => (await trx.selectFrom(VIEW).select('inhoud').execute()).map((r) => r.inhoud));

describe('migratie 0055: de verzender leest een bericht over een kind tot de aanbieder het heeft', () => {
  it('de inhoud staat in de view tot het bericht is aangenomen; een transportfout telt niet', async () => {
    await metBericht(async (trx) => {
      expect(await teLezen(trx)).toEqual(['<synthetisch/>']);
      await poging(trx, 1, 'transportfout');
      expect(await teLezen(trx)).toEqual(['<synthetisch/>']);
      await poging(trx, 2, 'aangenomen');
      expect(await teLezen(trx)).toEqual([]);
    });
  });

  it('langs de view om komt de verzender niet bij de inhoud, ook niet met `select *`', async () => {
    await metBericht(async (trx) => {
      const fouten = await alsVerzender(trx, async () => [
        await foutVan(trx, () => trx.selectFrom(TABEL).select('inhoud').execute()),
        await foutVan(trx, () => trx.selectFrom(TABEL).selectAll().execute()),
        // Wat hij voor een retourbericht nodig heeft, leest hij wel.
        await foutVan(trx, () => trx.selectFrom(TABEL).select(['id', 'identificatie', 'dagtekening']).execute()),
      ]);
      expect(fouten[0]).toMatch(/permission denied/);
      expect(fouten[1]).toMatch(/permission denied/);
      expect(fouten[2]).toBe('');
    });
  });

  it('de verzender krijgt precies deze kolommen, en geen andere rol krijgt de view', async () => {
    await metBericht(async (trx) => {
      const { rows } = await sql<{ kolom: string }>`
        select table_name || '.' || column_name as kolom from information_schema.column_privileges
        where grantee = 'ketenverzender_vlietdorp' and privilege_type = 'SELECT'
          and table_name in (${TABEL}, ${VIEW}, 'jeugdaanbiedertoewijzing', 'gemeente_instelling')`.execute(trx);
      expect(rows.map((r) => r.kolom).toSorted()).toEqual([
        'gemeente_instelling.gemeentecode',
        'jeugdaanbiedertoewijzing.aanbieder',
        'jeugdaanbiedertoewijzing.aanvraag',
        'jeugdaanbiedertoewijzing.id',
        `${VIEW}.id`,
        `${VIEW}.inhoud`,
        `${TABEL}.aanleiding`,
        `${TABEL}.dagtekening`,
        `${TABEL}.gemaakt_op`,
        `${TABEL}.id`,
        `${TABEL}.identificatie`,
        `${TABEL}.toewijzing`,
      ]);
      for (const rol of ['app', 'kennisgever', 'teambeheer', 'vernietiger']) {
        const { rows: mag } = await sql<{ mag: boolean }>`
          select has_table_privilege(${`${rol}_vlietdorp`}, ${VIEW}, 'SELECT') as mag`.execute(trx);
        expect(mag, rol).toEqual([{ mag: false }]);
      }
    });
  });

  it('up mag twee keer; down mag twee keer en geeft het oude recht terug; daarna weer up (LES-0014)', async () => {
    await metBericht(async (trx) => {
      await m0055.up(trx);
      await m0055.down(trx);
      await m0055.down(trx);
      expect(await alsVerzender(trx, () => foutVan(trx, () => trx.selectFrom(TABEL).select('inhoud').execute()))).toBe(
        '',
      );
      await m0055.up(trx);
      expect(await teLezen(trx)).toEqual(['<synthetisch/>']);
      expect(
        await alsVerzender(trx, () => foutVan(trx, () => trx.selectFrom(TABEL).select('inhoud').execute())),
      ).toMatch(/permission denied/);
    });
  });
});
