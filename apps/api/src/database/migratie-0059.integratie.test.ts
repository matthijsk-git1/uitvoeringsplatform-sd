import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0059 from './migraties/0059-beschikking-per-post.js';
import type { Schema } from './schema.js';

// Migratie 0059 (R-030 in docs/context/wmo-aanvraag/regels.md; ADR-0037, aanvulling 2026-12-23): een beschikking via het portaal
// of per post, wie een verzending ziet, schrijft en vernietigt, en dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in
// een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met een beschikking via het portaal over de aanvraag `A-0059`; andere beschikkingen per post zijn er even niet. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`truncate beschikking cascade`.execute(trx);
      await sql`insert into melding (id, meldingsdatum, status, team) values ('M-0059', '2027-01-11', 'in behandeling', 'standaard')`.execute(
        trx,
      );
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0059', 'M-0059', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
        values ('A-0059', 1, 'u-proef', '2027-02-09T09:00:00Z')`.execute(trx);
      await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
        values ('A-0059', 1, 1, 'u-proef', '2027-02-09T10:00:00Z')`.execute(trx);
      await sql`insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, dagtekening, bekendgemaakt_op,
          vastgesteld_door)
        values ('A-0059', 1, '{}', 'proef', 'nooit', '2027-02-15', ${OP}, 'u-proef')`.execute(trx);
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

const OP = '2027-02-15T10:00:00Z';
const wijzig = (
  trx: Transaction<Schema>,
  kanaal: string,
  bekendgemaaktOp: string | null,
  vastgesteldOp: string | null = OP,
) =>
  sql`update beschikking set kanaal = ${kanaal}, bekendgemaakt_op = ${bekendgemaaktOp}, vastgesteld_op = ${vastgesteldOp}
    where aanvraag = 'A-0059'`.execute(trx);
const verstuur = (trx: Transaction<Schema>, anders: Record<string, string> = {}) =>
  trx
    .insertInto('beschikking_verzending')
    .values({
      aanvraag: 'A-0059',
      verzonden_op: '2027-02-17',
      actor: 'u-proef',
      tijdstip: '2027-02-17T10:00:00Z',
      ...anders,
    })
    .execute();

describe('migratie 0059: een beschikking van de Wmo per post', () => {
  it('de app-rol leest en voegt toe; de vernietiger verwijdert, en leest alleen welke zaak en welke dag', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(rol || '_vlietdorp', 'beschikking_verzending', p)`.execute(trx);
      expect(rows.map((r) => r.recht).sort()).toEqual(['app insert', 'app select', 'vernietiger delete']);
      const { rows: kolommen } = await sql<{ kolom: string }>`
        select t || '.' || a.attname as kolom
        from unnest(array['beschikking', 'beschikking_verzending']) t
        join pg_attribute a on a.attrelid = t::regclass and a.attnum > 0 and not a.attisdropped
        where has_column_privilege('vernietiger_vlietdorp', t, a.attname, 'SELECT')`.execute(trx);
      expect(kolommen.map((r) => r.kolom).sort()).toEqual([
        'beschikking.aanvraag',
        'beschikking.dagtekening',
        'beschikking.kanaal',
        // Van migratie 0129: is het besluit een toekenning (R-034, R-088)?
        'beschikking.uitkomst',
        'beschikking_verzending.aanvraag',
        'beschikking_verzending.verzonden_op',
      ]);
    });
  });

  it('via het portaal met het tijdstip van bekendmaken op de dag van de dagtekening, per post dat van vaststellen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = (...rij: [string, string | null, (string | null)?]) => foutVan(trx, () => wijzig(trx, ...rij));
      expect(await fout('portaal', '2027-02-15T22:59:00Z')).toBe('');
      expect(await fout('portaal', OP, null)).toBe('');
      expect(await fout('post', null)).toBe('');
      for (const rij of [
        ['portaal', null],
        ['portaal', '2027-02-15T23:00:00Z'],
        ['post', OP],
        ['post', null, null],
        ['post', null, '2027-02-15T23:00:00Z'],
        ['e-mail', null],
      ] as [string, string | null, (string | null)?][]) {
        expect(await fout(...rij), rij.join(' ')).toMatch(/kanaal_klopt/);
      }
    });
  });

  it('één verzending per beschikking, niet later dan de dag van vastleggen in Nederlandse tijd', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = (anders: Record<string, string>) => foutVan(trx, () => verstuur(trx, anders));
      expect(await fout({ aanvraag: 'A-onbekend' })).toMatch(/fkey/);
      expect(await fout({ verzonden_op: '2027-02-18' })).toMatch(/niet_in_de_toekomst/);
      expect(await fout({ verzonden_op: '2027-02-18', tijdstip: '2027-02-17T23:30:00Z' })).toBe('');
      await verstuur(trx);
      expect(await fout({})).toMatch(/pkey/);
    });
  });

  it('up mag twee keer en laat een bestaande beschikking bij het portaal; down weigert zolang er een per post is', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0059.up(trx);
      await wijzig(trx, 'post', null);
      expect(await foutVan(trx, () => m0059.down(trx))).toContain('er is een beschikking per post');
      await wijzig(trx, 'portaal', OP);
      await m0059.down(trx);
      await m0059.down(trx);
      expect(await foutVan(trx, () => sql`update beschikking set dagtekening = '2027-02-16'`.execute(trx))).toMatch(
        /dagtekening_is_dag_van_bekendmaken/,
      );
      // Het schema van vóór deze migratie, met een beschikking erin: zo komt een oude back-up binnen.
      await m0059.up(trx);
      const beschikking = await trx.selectFrom('beschikking').select('kanaal').executeTakeFirstOrThrow();
      expect(beschikking.kanaal).toBe('portaal');
    });
  });
});
