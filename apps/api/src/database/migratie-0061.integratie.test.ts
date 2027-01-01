import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0061 from './migraties/0061-aanvraag-intrekken.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import * as m0135 from './migraties/0135-doorsturen-en-sluiten.js';
import type { Schema } from './schema.js';

// Migratie 0061 (R-048 in docs/context/wmo-aanvraag/regels.md; ADR-0045): wat een intrekking vastlegt, wie haar ziet, schrijft en
// vernietigt, de nieuwe soort bericht, en dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `A-0061`; andere intrekkingen zijn er even niet. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`truncate aanvraagintrekking`.execute(trx);
      await sql`insert into melding (id, meldingsdatum, status, team) values ('M-0061', '2027-01-11', 'in behandeling', 'standaard')`.execute(
        trx,
      );
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0061', 'M-0061', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await sql`with h as (insert into herkomst (soort) values ('invoer') returning id)
        insert into persoon (id, gegevens_herkomst) select 'P-0061', id from h`.execute(trx);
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

const trekIn = (trx: Transaction<Schema>, anders: Record<string, string> = {}) =>
  trx
    .insertInto('aanvraagintrekking')
    .values({
      aanvraag: 'A-0061',
      ingetrokken_op: '2027-02-09',
      weg: 'telefoon',
      actor: 'u-proef',
      tijdstip: '2027-02-10T09:00:00Z',
      ...anders,
    })
    .execute();

const bericht = (trx: Transaction<Schema>, id: string, melding: string | null = 'M-0061') =>
  sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op)
    values (${id}, 'P-0061', ${melding}, 'aanvraag ingetrokken', '{}', '2027-02-10T09:00:00Z')`.execute(trx);

describe('migratie 0061: een aanvraag voor de Wmo intrekken', () => {
  it('de app-rol leest en voegt toe; de vernietiger verwijdert, en leest alleen welke aanvraag', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(rol || '_vlietdorp', 'aanvraagintrekking', p)`.execute(trx);
      expect(rows.map((r) => r.recht).sort()).toEqual(['app insert', 'app select', 'vernietiger delete']);
      const { rows: kolommen } = await sql<{ kolom: string }>`
        select a.attname as kolom from pg_attribute a
        where a.attrelid = 'aanvraagintrekking'::regclass and a.attnum > 0 and not a.attisdropped
          and has_column_privilege('vernietiger_vlietdorp', 'aanvraagintrekking', a.attname, 'SELECT')`.execute(trx);
      expect(kolommen.map((r) => r.kolom)).toEqual(['aanvraag']);
    });
  });

  it('één intrekking per aanvraag, op een bekende manier, niet later dan de dag van vastleggen in Nederlandse tijd', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = (anders: Record<string, string>) => foutVan(trx, () => trekIn(trx, anders));
      expect(await fout({ aanvraag: 'A-onbekend' })).toMatch(/fkey/);
      expect(await fout({ weg: 'portaal' })).toMatch(/weg_geldig/);
      expect(await fout({ ingetrokken_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst/);
      expect(await fout({ ingetrokken_op: '2027-02-11', tijdstip: '2027-02-10T23:30:00Z' })).toBe('');
      for (const weg of ['brief', 'e-mail', 'telefoon', 'balie']) expect(await fout({ weg })).toBe('');
      await trekIn(trx);
      expect(await fout({})).toMatch(/pkey/);
    });
  });

  it('hoogstens één bevestiging als bericht, en alleen bij een melding', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await foutVan(trx, () => bericht(trx, 'B-0061', null))).toMatch(/intrekking_bij_melding/);
      await bericht(trx, 'B-0061');
      expect(await foutVan(trx, () => bericht(trx, 'B-0062'))).toMatch(/intrekking_per_melding/);
    });
  });

  it('up mag twee keer; down weigert zolang er iets is ingetrokken, en laat een bericht staan', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Een soort van migratie 0130, van andere tests in deze database (LES-0011).
      await sql`delete from kennisgevingverzending where bericht in (select id from bericht where soort in ('reactie gevraagd', 'aanvulling gevraagd'))`.execute(
        trx,
      );
      await sql`delete from bericht where soort in ('reactie gevraagd', 'aanvulling gevraagd')`.execute(trx);
      await m0061.up(trx);
      await trekIn(trx);
      expect(await foutVan(trx, () => m0061.down(trx))).toContain('er is een aanvraag ingetrokken');
      await sql`delete from aanvraagintrekking`.execute(trx);
      await bericht(trx, 'B-0061');
      await sql`truncate doorsturing, zaaksluiting`.execute(trx);
      await m0135.down(trx);
      await m0119.down(trx);
      await m0117.down(trx);
      await m0061.down(trx);
      await m0061.down(trx);
      expect(await foutVan(trx, () => bericht(trx, 'B-0062'))).toMatch(/bericht_soort_geldig/);
      await m0061.up(trx);
      await trekIn(trx);
      expect(await trx.selectFrom('aanvraagintrekking').select('aanvraag').execute()).toEqual([{ aanvraag: 'A-0061' }]);
    });
  });
});
