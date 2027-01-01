import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0083 from './migraties/0083-laatste-dag-product.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0083 (R-028 van wmo-aanvraag, R-043 van jeugd; ADR-0051, aanvulling 2026-12-25; AUD-071): een product of aanbieder krijgt een
// laatste dag, en een gebruikt product gaat niet weg. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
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

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. Wat lukte, gaat ook terug. */
async function foutVan(trx: Transaction<Schema>, opdracht: string): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test, geen invoer
  const fout = await sql
    .raw(opdracht)
    .execute(trx)
    .then(
      () => '',
      (f: unknown) => String(f),
    );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const kolommen = async (trx: Transaction<Schema>): Promise<string[]> =>
  (
    await sql<{ tabel: string }>`select table_name as tabel from information_schema.columns
      where table_schema = 'public' and column_name = 'laatste_dag'
        and table_name not in ('beslisuitstel', 'jeugdbeslisuitstel') order by 1`.execute(trx)
  ).rows.map((r) => r.tabel);

/** Een eigen aanbieder en voorziening met een product in beide domeinen, los van wat andere tests gebruiken. */
async function zetProductenNeer(trx: Transaction<Schema>): Promise<void> {
  await sql`insert into aanbieder (id, naam, agb_code) values ('ab-0083', 'Proefaanbieder', '00000083')`.execute(trx);
  await sql`insert into voorziening (id, naam) values ('vz-0083', 'Proefvoorziening')`.execute(trx);
  await sql`insert into voorziening_product (voorziening, aanbieder, categorie, code)
    values ('vz-0083', 'ab-0083', '02', 'PR83')`.execute(trx);
  await sql`insert into jeugdproduct (voorziening, aanbieder, categorie, code)
    values ('jeugdhulp-ambulant', 'ab-0083', '45', 'PJ83')`.execute(trx);
}

async function zetWmoAanvraagKlaar(trx: Transaction<Schema>): Promise<void> {
  await trx.insertInto('melding').values({ id: 'M-0083', meldingsdatum: '2027-02-08', team: 'standaard' }).execute();
  await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
    values ('A-0083', 'M-0083', 'vz-0083', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
  await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
    values ('A-0083', 1, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
}

const WEG_WMO = `delete from voorziening_product where voorziening = 'vz-0083'`;
const WEG_JEUGD = `delete from jeugdproduct where aanbieder = 'ab-0083'`;
const GEBRUIKT = /geef het een laatste dag/;

describe('migratie 0083: een product stopt op een dag', () => {
  it('de laatste dag staat bij het product en de aanbieder, en komt in de geschiedenis van de inrichting', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0119.down(trx);
      await zetProductenNeer(trx);
      await sql`update jeugdproduct set laatste_dag = '2027-03-31' where aanbieder = 'ab-0083'`.execute(trx);
      await sql`update aanbieder set laatste_dag = '2027-02-28' where id = 'ab-0083'`.execute(trx);
      const { rows } = await sql<{ tabel: string; van: string | null; naar: string | null }>`
        select tabel, oud->>'laatste_dag' as van, nieuw->>'laatste_dag' as naar from inrichting_geschiedenis
        where soort = 'wijzigen' and object in ('ab-0083', 'jeugdhulp-ambulant/ab-0083') order by id`.execute(trx);
      expect(rows).toEqual([
        { tabel: 'jeugdproduct', van: null, naar: '2027-03-31' },
        { tabel: 'aanbieder', van: null, naar: '2027-02-28' },
      ]);
    });
  });

  it('Wmo: een product zonder besluit gaat weg; na het aanbieden van een besluit weigert de database, ook een andere voorziening', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0119.down(trx);
      await zetProductenNeer(trx);
      await zetWmoAanvraagKlaar(trx);
      expect(await foutVan(trx, WEG_WMO)).toBe('');
      await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
        values ('A-0083', 1, 0, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
      expect(await foutVan(trx, WEG_WMO)).toMatch(GEBRUIKT);
      expect(
        await foutVan(
          trx,
          `update voorziening_product set voorziening = 'begeleiding-anders' where voorziening = 'vz-0083'`,
        ),
      ).toMatch(GEBRUIKT);
      // Een andere aanbieder, een andere code of een laatste dag kan gewoon: de toewijzing heeft haar eigen momentopname.
      expect(
        await foutVan(
          trx,
          `update voorziening_product set code = 'NW83', laatste_dag = '2027-03-31' where voorziening = 'vz-0083'`,
        ),
      ).toBe('');
    });
  });

  it('Jeugd: een concept dat de aanbieder noemt, houdt het product al vast', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0119.down(trx);
      await zetProductenNeer(trx);
      await zetJeugdaanvraagKlaar(trx, '0083');
      expect(await foutVan(trx, WEG_JEUGD)).toBe('');
      await sql`insert into jeugdbesluitconcept (aanvraag, versie, aanbieder, actor, tijdstip)
        values ('JA-0083', 1, 'ab-0083', 'u-proef', '2027-02-09T09:00:00Z')`.execute(trx);
      expect(await foutVan(trx, WEG_JEUGD)).toMatch(GEBRUIKT);
      expect(
        await foutVan(
          trx,
          `update jeugdproduct set aanbieder = (select id from aanbieder where id <> 'ab-0083' limit 1)
           where aanbieder = 'ab-0083'`,
        ),
      ).toMatch(GEBRUIKT);
      expect(await foutVan(trx, `update jeugdproduct set laatste_dag = '2027-03-31' where aanbieder = 'ab-0083'`)).toBe(
        '',
      );
    });
  });

  it('terug kan alleen zonder laatste dag; up en down mogen twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0119.down(trx);
      const alle = ['aanbieder', 'jeugdproduct', 'voorziening_product'];
      expect(await kolommen(trx)).toEqual(alle);
      await m0083.up(trx);
      await zetProductenNeer(trx);
      await sql`update aanbieder set laatste_dag = '2027-02-28' where id = 'ab-0083'`.execute(trx);
      await sql`savepoint poging`.execute(trx);
      await expect(m0083.down(trx)).rejects.toThrow(/gaat niet ongemerkt weg/);
      await sql`rollback to savepoint poging`.execute(trx);
      await sql`update aanbieder set laatste_dag = null`.execute(trx);
      // Ook een product dat het beheer in een andere test een laatste dag gaf (R-075).
      await sql`update voorziening_product set laatste_dag = null`.execute(trx);
      await sql`update jeugdproduct set laatste_dag = null`.execute(trx);
      await m0083.down(trx);
      await m0083.down(trx);
      expect(await kolommen(trx)).toEqual([]);
      expect(await foutVan(trx, WEG_JEUGD)).toBe('');
      await m0083.up(trx);
      await m0083.up(trx);
      expect(await kolommen(trx)).toEqual(alle);
    });
  });

  it('de rollen die de producten lezen, lezen de laatste dag mee; alleen het beheer wijzigt hem, bij een aanbieder (R-075)', async () => {
    const { rows } = await sql<{ recht: string }>`
      select rol || ' ' || lower(p) || ' ' || tabel as recht
      from unnest(array['app', 'teambeheer', 'kennisgever', 'vernietiger']) rol, unnest(array['SELECT', 'UPDATE']) p,
        unnest(array['voorziening_product', 'jeugdproduct', 'aanbieder']) tabel
      where has_column_privilege(rol || '_vlietdorp', tabel, 'laatste_dag', p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'app select aanbieder',
      'app select jeugdproduct',
      'app select voorziening_product',
      'teambeheer select aanbieder',
      'teambeheer select jeugdproduct',
      'teambeheer select voorziening_product',
      'teambeheer update aanbieder',
    ]);
  });
});
