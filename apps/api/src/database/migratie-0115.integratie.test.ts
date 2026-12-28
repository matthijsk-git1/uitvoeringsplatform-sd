import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0115 from './migraties/0115-verzenddag-verbeteren.js';
import type { Schema } from './schema.js';

// Migratie 0115 (R-068 van inkomen; ADR-0047, aanvulling 2026-12-28; V-I33): de dag van verzending verbeteren. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Een toekenning van 22 februari 2027 die die dag op de post ging, met een betaalopdracht. */
const inTransactie = async (
  werk: (trx: Transaction<Schema>, aanvraag: string, kenmerk: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const kenmerk = await zetBetaalopdrachtKlaar(trx, aanvraag);
      await werk(trx, aanvraag, kenmerk);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const verbeter = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbekendmaking_verbetering')
    .values({
      aanvraag,
      volgnummer: 1,
      nummer: 1,
      bekendgemaakt_op: '2027-02-24',
      bezwaar_tot: '2027-04-07',
      reden: 'Synthetisch',
      actor: 'u-ivo',
      tijdstip: '2027-03-01T10:00:00Z',
      ...anders,
    })
    .execute();
const geldend = (trx: Transaction<Schema>, aanvraag: string) =>
  trx
    .selectFrom('geldende_inkomensbekendmaking')
    .select(['volgnummer', 'kanaal', 'bekendgemaakt_op', 'bezwaar_tot'])
    .where('aanvraag', '=', aanvraag)
    .execute();

describe('migratie 0115: de dag van verzending verbeteren', () => {
  it('de laatste verbetering geldt; zonder verbetering de eerste dag', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const post = { volgnummer: 1, kanaal: 'post' };
      expect(await geldend(trx, aanvraag)).toEqual([
        { ...post, bekendgemaakt_op: '2027-02-22', bezwaar_tot: '2027-04-05' },
      ]);
      await verbeter(trx, aanvraag);
      await verbeter(trx, aanvraag, { nummer: 2, bekendgemaakt_op: '2027-02-23', bezwaar_tot: '2027-04-06' });
      expect(await geldend(trx, aanvraag)).toEqual([
        { ...post, bekendgemaakt_op: '2027-02-23', bezwaar_tot: '2027-04-06' },
      ]);
    });
  });

  it('dezelfde eisen als aan de eerste dag, met een reden, en alleen een andere dag', async () => {
    await inTransactie(async (trx, aanvraag) => {
      for (const [anders, verwacht] of [
        [{ bekendgemaakt_op: '2027-02-21' }, 'voordat het is vastgesteld'],
        [{ bekendgemaakt_op: '2027-03-02', bezwaar_tot: '2027-04-13' }, 'niet_in_de_toekomst'],
        [{ bezwaar_tot: '2027-04-06' }, 'zes_weken_bezwaar'],
        [{ reden: ' ' }, 'reden_geldig'],
        [{ reden: 'x'.repeat(501) }, 'reden_geldig'],
        [{ bekendgemaakt_op: '2027-02-22' }, 'staat er al'],
        [{ nummer: 2 }, 'volgen op elkaar'],
        [{ volgnummer: 2 }, 'verbetering_van_post'],
      ] as const) {
        expect(await fout(trx, () => verbeter(trx, aanvraag, anders))).toContain(verwacht);
      }
      await verbeter(trx, aanvraag);
      expect(await fout(trx, () => verbeter(trx, aanvraag, { nummer: 2 }))).toContain('staat er al');
    });
  });

  it('niet bij een besluit via het portaal', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await trx.insertInto('inkomensinstemming').values({ aanvraag, tijdstip: '2027-02-20T10:00:00Z' }).execute();
      await sql`update inkomensbekendmaking set kanaal = 'portaal' where aanvraag = ${aanvraag}`.execute(trx);
      expect(await fout(trx, () => verbeter(trx, aanvraag))).toContain('verbetering_van_post');
    });
  });

  it('een betaling buiten het systeem telt vanaf de verbeterde dag (migratie 0112)', async () => {
    await inTransactie(async (trx, aanvraag, kenmerk) => {
      const op = '2027-02-26T10:00:00Z';
      await trx.insertInto('betaalpoging').values({ kenmerk, nummer: 1, rekening: 1, tijdstip: op }).execute();
      await trx
        .insertInto('betaalantwoord')
        .values({ kenmerk, volgnummer: 1, poging: null, soort: 'geweigerd', reden: 'anders', ontvangen_op: op })
        .execute();
      const wie = { actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: '2027-03-08T10:00:00Z' };
      const handelAf = () =>
        trx
          .insertInto('betaalafhandeling')
          .values({ kenmerk, betaald_op: '2027-02-23', toelichting: 'Synthetisch', ...wie })
          .execute();
      expect(await fout(trx, handelAf)).toBe('');
      await verbeter(trx, aanvraag);
      expect(await fout(trx, handelAf)).toContain('de dag van betalen');
      await verbeter(trx, aanvraag, { nummer: 2, bekendgemaakt_op: '2027-02-23', bezwaar_tot: '2027-04-06' });
      expect(await fout(trx, handelAf)).toBe('');
    });
  });

  it('de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r.rolname || ' ' || t || ' ' || p as recht
      from pg_roles r, unnest(array['inkomensbekendmaking_verbetering', 'geldende_inkomensbekendmaking']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and not pg_has_role(r.oid, (select relowner from pg_class where oid = 'inkomensbekendmaking_verbetering'::regclass), 'member')
        and has_table_privilege(r.oid, t::regclass, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen_vlietdorp geldende_inkomensbekendmaking SELECT',
      'inkomen_vlietdorp inkomensbekendmaking_verbetering INSERT',
      'inkomen_vlietdorp inkomensbekendmaking_verbetering SELECT',
      'vernietiger_vlietdorp inkomensbekendmaking_verbetering DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een verbetering is', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await m0115.up(trx);
      await sql`savepoint leeg`.execute(trx);
      await verbeter(trx, aanvraag);
      expect(await fout(trx, () => m0115.down(trx))).toContain('de tabel gaat niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await m0115.down(trx);
      await m0115.down(trx);
      expect((await sql`select to_regclass('geldende_inkomensbekendmaking') as over`.execute(trx)).rows).toEqual([
        { over: null },
      ]);
      await m0115.up(trx);
      await verbeter(trx, aanvraag);
    }, maakInkomenLeeg);
  });
});
