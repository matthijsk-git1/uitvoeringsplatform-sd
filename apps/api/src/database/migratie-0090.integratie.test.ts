import { randomUUID } from 'node:crypto';
import { type Insertable, type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MEDIATYPEN } from '../documentinhoud/domain/inhoud.js';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { INKOMENSDOCUMENTSOORTEN } from '../inkomen/domain/document.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0090 from './migraties/0090-inkomensdocument.js';
import * as m0116 from './migraties/0116-stuk-na-het-besluit.js';
import type { InkomensdocumentTabel, Schema } from './schema.js';

// Migratie 0090 (R-060 van inkomen; ADR-0030; ADR-0050, optie 3A): een document bij een aanvraag. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>, run: string) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx, await zetKlaar(trx));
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

/** Een aanvraag van een verzonnen inwoner zonder BSN, in een eigen team. */
async function zetKlaar(trx: Transaction<Schema>): Promise<string> {
  const run = randomUUID();
  await trx
    .insertInto('team')
    .values({ id: `inkomen-${run}`, naam: 'Proef Inkomen', domein: 'inkomen' })
    .execute();
  await sql`insert into herkomst (id, soort) values (${`h-${run}`}, 'brp')`.execute(trx);
  await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst)
    values (${`p-${run}`}, 'Nora', 'Synthetisch', '1992-06-15', ${`h-${run}`})`.execute(trx);
  await trx
    .insertInto('inkomensaanvraag')
    .values({
      id: `IA-${run}`,
      team: `inkomen-${run}`,
      weg: 'portaal',
      kostensoort: 'eigen bijdrage rechtsbijstand',
      ontvangen_op: '2027-02-08T09:15:00Z',
      datum_van_ontvangst: '2027-02-08',
      persoon: `p-${run}`,
      koppelgrond: 'gelijk BSN',
      koppelherkomst: `h-${run}`,
      buiten_de_route: [],
      instemming_portaal_op: null,
    })
    .execute();
  return run;
}

const voegToe = (trx: Transaction<Schema>, run: string, over: Partial<Insertable<InkomensdocumentTabel>> = {}) => {
  const id = randomUUID();
  return trx
    .insertInto('inkomensdocument')
    .values({
      id,
      aanvraag: `IA-${run}`,
      soort: 'besluit van de Raad',
      mediatype: 'application/pdf',
      grootte: 9,
      sha256: '0'.repeat(64),
      objectsleutel: id,
      objectversie: 'v1',
      herkomst: 'inwoner',
      toegevoegd_door: `p-${run}`,
      toegevoegd_op: '2027-02-08T09:16:00Z',
      ...over,
    })
    .execute();
};

describe('migratie 0090: een document bij een aanvraag bijzondere bijstand', () => {
  it('kent dezelfde soorten en bestandstypen als de code, en laat meer dan één document toe', async () => {
    await inTransactie(async (trx, run) => {
      for (const soort of INKOMENSDOCUMENTSOORTEN) await voegToe(trx, run, { soort });
      for (const mediatype of MEDIATYPEN) await voegToe(trx, run, { mediatype });
    });
  });

  it.each<[string, Partial<Insertable<InkomensdocumentTabel>>, string]>([
    ['een andere soort', { soort: 'loonstrook' }, 'soort_geldig'],
    ['een ander bestandstype', { mediatype: 'text/html' }, 'mediatype_geldig'],
    ['een leeg bestand', { grootte: 0 }, 'grootte_geldig'],
    ['meer dan 5 MB', { grootte: 5 * 1024 * 1024 + 1 }, 'grootte_geldig'],
    ['een sha256 die er geen is', { sha256: 'abc' }, 'sha256_geldig'],
    ['een onbekende herkomst', { herkomst: 'raad' }, 'herkomst_geldig'],
  ])('weigert %s', async (_, over, verwacht) => {
    await inTransactie(async (trx, run) => {
      expect(await fout(trx, () => voegToe(trx, run, over))).toContain(`inkomensdocument_${verwacht}`);
    });
  });

  it('dezelfde sleutel van een inzending mag één keer (ADR-0046)', async () => {
    await inTransactie(async (trx, run) => {
      const inzending = randomUUID();
      await voegToe(trx, run, { inzending });
      expect(await fout(trx, () => voegToe(trx, run, { inzending }))).toContain('inkomensdocument_inzending');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || p as recht
      from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', 'inkomensdocument', p)
        or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r || '_vlietdorp', 'inkomensdocument', p))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen INSERT',
      'inkomen SELECT',
      'vernietiger DELETE',
      'vernietiger SELECT',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een document is', async () => {
    await inTransactie(async (trx, run) => {
      await voegToe(trx, run);
      await m0090.up(trx);
      expect(await fout(trx, () => m0090.down(trx))).toContain('de tabel gaat niet weg');
      await sql`truncate inkomensdocument cascade`.execute(trx);
      await m0116.down(trx);
      await m0090.down(trx);
      await m0090.down(trx);
      await m0090.up(trx);
      expect(await trx.selectFrom('inkomensdocument').select('id').execute()).toEqual([]);
    });
  });
});
