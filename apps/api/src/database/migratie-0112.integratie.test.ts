import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0112 (R-069 en R-071 van inkomen; ADR-0049, aanvulling 2026-12-27; V-I29): vastleggen dat een geweigerde betaling buiten het systeem is gedaan. Als
// beheerrol in een transactie die altijd teruggaat (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const GEWEIGERD_OP = '2027-03-03T10:00:00Z';
const NU = '2027-03-08T10:00:00Z';

/** Een vrijgegeven opdracht, aangeboden op 3 maart. */
const metOpdracht = async (
  werk: (trx: Transaction<Schema>, kenmerk: string, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const kenmerk = await zetBetaalopdrachtKlaar(trx, aanvraag);
      await poging(trx, kenmerk, 1);
      await werk(trx, kenmerk, aanvraag);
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

const poging = (trx: Transaction<Schema>, kenmerk: string, nummer: number, tijdstip = GEWEIGERD_OP) =>
  trx.insertInto('betaalpoging').values({ kenmerk, nummer, rekening: 1, tijdstip }).execute();
const antwoord = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, soort: string, anders: object = {}) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, soort, poging: null, reden: null, ontvangen_op: GEWEIGERD_OP, ...anders })
    .execute();
const handelAf = (trx: Transaction<Schema>, kenmerk: string, anders: object = {}) =>
  trx
    .insertInto('betaalafhandeling')
    .values({
      kenmerk,
      betaald_op: '2027-03-05',
      toelichting: 'Synthetisch',
      actor: 'u-udo',
      rol: 'uitkeringsadministrateur',
      tijdstip: NU,
      ...anders,
    })
    .execute();
const sluit = (trx: Transaction<Schema>, aanvraag: string, betaling: string) =>
  trx
    .insertInto('inkomenssluiting')
    .values({ aanvraag, volgnummer: 1, feit: 3, betaling, actor: 'u-ivo', tijdstip: '2027-03-09T10:00:00Z' })
    .execute();
const isGesloten = async (trx: Transaction<Schema>, aanvraag: string) =>
  (await trx.selectFrom('gesloten_inkomensdossier').select('aanvraag').where('aanvraag', '=', aanvraag).execute())
    .length === 1;

const NIET_AF_TE_HANDELEN = 'niet te vervangen is';

describe('migratie 0112: een betaling buiten het systeem', () => {
  it.each([
    ['anders', null],
    ['kenmerk bekend', null],
    [null, null],
    ['rekeningnummer', NIET_AF_TE_HANDELEN],
  ])('na een weigering met reden %s', async (reden, verwacht) => {
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'geweigerd', { reden });
      const uitkomst = await fout(trx, () => handelAf(trx, kenmerk));
      if (verwacht === null) expect(uitkomst).toBe('');
      else expect(uitkomst).toContain(verwacht);
    });
  });

  it('om het rekeningnummer wel als van een eerdere poging de uitkomst nog open is', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'niet bekend', { poging: 1 });
      await trx
        .insertInto('betaalbeslissing')
        .values({ kenmerk, poging: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: NU })
        .execute();
      await poging(trx, kenmerk, 2, NU);
      await antwoord(trx, kenmerk, 2, 'geweigerd', { reden: 'rekeningnummer' });
      expect(await fout(trx, () => handelAf(trx, kenmerk))).toContain(NIET_AF_TE_HANDELEN);
      // Kwam dat eerste antwoord nooit, dan is de eerste poging nog open.
      await sql`delete from betaalantwoord where kenmerk = ${kenmerk} and soort = 'niet bekend'`.execute(trx);
      expect(await fout(trx, () => handelAf(trx, kenmerk))).toBe('');
    });
  });

  it('niet zonder antwoord, en niet na een andere stand', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      expect(await fout(trx, () => handelAf(trx, kenmerk))).toContain(NIET_AF_TE_HANDELEN);
      for (const [i, soort] of ['aangenomen', 'uitgevoerd', 'teruggeboekt'].entries()) {
        await antwoord(trx, kenmerk, i + 1, soort);
        expect(await fout(trx, () => handelAf(trx, kenmerk))).toContain(NIET_AF_TE_HANDELEN);
      }
    });
  });

  it('met een toelichting, door de juiste rol, met een dag tussen de bekendmaking en vandaag', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'geweigerd', { reden: 'anders' });
      for (const [anders, verwacht] of [
        [{ toelichting: ' ' }, 'betaalafhandeling_toelichting_geldig'],
        [{ toelichting: 'x'.repeat(2_001) }, 'betaalafhandeling_toelichting_geldig'],
        [{ rol: 'inkomensconsulent' }, 'betaalafhandeling_rol_geldig'],
        // De toekenning van de testhulp is op 22 februari bekendgemaakt.
        [{ betaald_op: '2027-02-21' }, 'de dag van betalen'],
        [{ betaald_op: '2027-03-09' }, 'de dag van betalen'],
        // Kwart over elf 's avonds in Londen is in Nederland de volgende dag.
        [{ betaald_op: '2027-03-09', tijdstip: '2027-03-08T23:15:00Z' }, ''],
        [{ betaald_op: '2027-02-22' }, ''],
      ] as const) {
        expect(await fout(trx, () => handelAf(trx, kenmerk, anders))).toContain(verwacht);
      }
      await handelAf(trx, kenmerk);
      expect(await fout(trx, () => handelAf(trx, kenmerk))).toContain('betaalafhandeling_pkey');
    });
  });

  it('nooit door wie de toekenning voorbereidde of vaststelde (R-069)', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'geweigerd', { reden: 'anders' });
      for (const actor of ['u-ivo', 'u-ines']) {
        expect(await fout(trx, () => handelAf(trx, kenmerk, { actor }))).toContain('voorbereidde of vaststelde');
      }
    });
  });

  it('daarna is het dossier te sluiten; zonder blijft het open', async () => {
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await antwoord(trx, kenmerk, 1, 'geweigerd', { reden: 'anders' });
      await sluit(trx, aanvraag, kenmerk);
      expect(await isGesloten(trx, aanvraag)).toBe(false);
      await handelAf(trx, kenmerk);
      expect(await isGesloten(trx, aanvraag)).toBe(true);
    });
  });

  it('de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r.rolname || ' ' || p as recht from pg_roles r, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r.oid, 'betaalafhandeling', p) and not r.rolsuper and r.rolname not like 'pg\\_%'
        and r.rolname like '%vlietdorp%' and r.oid <> (select relowner from pg_class where relname = 'betaalafhandeling')
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen_vlietdorp INSERT',
      'inkomen_vlietdorp SELECT',
      'vernietiger_vlietdorp DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een afhandeling is, en daarna telt alleen een uitgevoerde betaling', async () => {
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await antwoord(trx, kenmerk, 1, 'geweigerd', { reden: 'anders' });
      await m0112.up(trx);
      await handelAf(trx, kenmerk);
      await sluit(trx, aanvraag, kenmerk);
      expect(await fout(trx, () => m0112.down(trx))).toContain('gaat niet weg');
      await trx.deleteFrom('betaalafhandeling').execute();
      await m0112.down(trx);
      await m0112.down(trx);
      expect((await sql`select to_regclass('betaalafhandeling') as over`.execute(trx)).rows).toEqual([{ over: null }]);
      expect(await isGesloten(trx, aanvraag)).toBe(false);
      await m0112.up(trx);
      await handelAf(trx, kenmerk);
      expect(await isGesloten(trx, aanvraag)).toBe(true);
    }, maakInkomenLeeg);
  });
});
