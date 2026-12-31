import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0132 from './migraties/0132-jeugd-reactie-en-uitstel.js';
import type { Schema } from './schema.js';

// Migratie 0132 (R-094 in docs/context/jeugd/regels.md; ADR-0055): de vraag om een reactie, de reactie en uitstel met instemming bij Jeugd, en het
// uitstel in `lopende_termijnen` (R-077). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag jeugdhulp `JA-0132` van `ouder-0132`. */
async function inTransactie(
  werk: (trx: Transaction<Schema>, wie: { readonly aanvraag: string; readonly ouder: string }) => Promise<void>,
): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetJeugdaanvraagKlaar(trx, '0132');
      await werk(trx, { aanvraag: 'JA-0132', ouder: 'ouder-0132' });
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

const TIJDSTIP = '2027-02-10T09:00:00Z';
const VAN = { volgnummer: 1, actor: 'u-0132', tijdstip: TIJDSTIP };
const vraag = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('jeugdreactieverzoek')
    .values({
      ...VAN,
      aanvraag,
      afwijking: 'Synthetische afwijking',
      gevraagd_op: '2027-02-10',
      uiterlijk: '2027-02-17',
      kanaal: 'portaal',
      ...anders,
    })
    .execute();
const reactie = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('jeugdreactie')
    .values({
      ...VAN,
      aanvraag,
      gereageerd_op: '2027-02-10',
      weg: 'telefoon',
      inhoud: 'Synthetische reactie',
      ...anders,
    })
    .execute();
const uitstel = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('jeugdbeslisuitstel')
    .values({
      ...VAN,
      aanvraag,
      ingestemd_op: '2027-02-10',
      weg: 'e-mail',
      eerste_dag: '2027-02-10',
      laatste_dag: '2027-02-10',
      ...anders,
    })
    .execute();

describe('migratie 0132: laten reageren en uitstel bij Jeugd', () => {
  it('alleen de app-rol kan erbij: lezen en toevoegen', async () => {
    const { rows } = await sql<{ recht: string }>`
      select t || ': ' || r || ' ' || lower(p) as recht
      from unnest(array['jeugdreactieverzoek', 'jeugdreactie', 'jeugdbeslisuitstel']) with ordinality x(t, o),
        unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q),
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality z(p, s)
      where has_table_privilege(r || '_vlietdorp', t, p) order by o, q, s`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(
      ['jeugdreactieverzoek', 'jeugdreactie', 'jeugdbeslisuitstel'].flatMap((t) => [
        `${t}: app select`,
        `${t}: app insert`,
      ]),
    );
  });

  it('een vraag, een reactie en uitstel kloppen elk met hun dagen', async () => {
    await inTransactie(async (trx, { aanvraag }) => {
      const fout = (leg: typeof vraag, anders: object = {}) => foutVan(trx, () => leg(trx, aanvraag, anders));
      expect(await fout(vraag)).toBe('');
      expect(await fout(vraag, { kanaal: 'balie' })).toMatch(/kanaal_geldig/);
      expect(await fout(vraag, { afwijking: ' ' })).toMatch(/afwijking_gevuld/);
      expect(await fout(vraag, { uiterlijk: '2027-02-10' })).toMatch(/tijd_om_te_reageren/);
      expect(await fout(vraag, { gevraagd_op: '2027-02-09' })).toMatch(/dag_van_vragen/);
      expect(await fout(reactie)).toMatch(/jeugdreactie_fk/);
      await vraag(trx, aanvraag);
      expect(await fout(reactie, { weg: 'portaal' })).toMatch(/weg_geldig/);
      expect(await fout(reactie, { gereageerd_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst/);
      await reactie(trx, aanvraag);
      expect(await fout(reactie)).toMatch(/jeugdreactie_pk/);
      expect(await fout(uitstel)).toBe('');
      expect(await fout(uitstel, { weg: 'telefoon' })).toMatch(/weg_geldig/);
      expect(await fout(uitstel, { eerste_dag: '2027-02-09' })).toMatch(/na_instemming/);
      expect(await fout(uitstel, { eerste_dag: '2027-02-11' })).toMatch(/einde_na_begin/);
    });
  });

  it('meer dan één bericht `reactie gevraagd` per aanvraag kan, van de andere soorten hoogstens één', async () => {
    await inTransactie(async (trx, { aanvraag, ouder }) => {
      const bericht = (id: string, soort: string) =>
        sql`insert into jeugdbericht (id, aanvraag, persoon, soort, inhoud, datum, toegankelijk_op)
          values (${id}, ${aanvraag}, ${ouder}, ${soort}, '{}', '2027-02-17', ${TIJDSTIP})`.execute(trx);
      for (const id of ['B-0132-1', 'B-0132-2']) await bericht(id, 'reactie gevraagd');
      await bericht('B-0132-3', 'besluit');
      expect(await foutVan(trx, () => bericht('B-0132-4', 'besluit'))).toMatch(/een_per_soort/);
      expect(await foutVan(trx, () => bericht('B-0132-5', 'iets anders'))).toMatch(/soort_geldig/);
    });
  });

  it('de lopende termijnen noemen het uitstel, en een dag in twee perioden telt één keer', async () => {
    await inTransactie(async (trx, { aanvraag }) => {
      await sql`update jeugdaanvraag set datum_van_ontvangst = '2027-02-08' where id = ${aanvraag}`.execute(trx);
      await uitstel(trx, aanvraag, { eerste_dag: '2027-03-01', laatste_dag: '2027-03-07' });
      await uitstel(trx, aanvraag, { volgnummer: 2, eerste_dag: '2027-03-07', laatste_dag: '2027-03-13' });
      const { rows } = await sql`select begindag::text, aantal from lopende_termijnen('jeugd-beslissen')
        where dagen_uitstel = 13`.execute(trx);
      expect(rows).toEqual([{ begindag: '2027-02-08', aantal: 1 }]);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er iets is vastgelegd', async () => {
    await inTransactie(async (trx, { aanvraag }) => {
      await sql`truncate jeugdreactieverzoek, jeugdbeslisuitstel cascade`.execute(trx);
      await sql`delete from jeugdbericht where soort = 'reactie gevraagd'`.execute(trx);
      await m0132.up(trx);
      for (const leg of [vraag, uitstel]) {
        await sql`savepoint vol`.execute(trx);
        await leg(trx, aanvraag);
        expect(await foutVan(trx, () => m0132.down(trx))).toContain('de tabellen gaan niet weg');
        await sql`rollback to savepoint vol`.execute(trx);
      }
      await m0132.down(trx);
      await m0132.down(trx);
      const { rows } = await sql`select * from lopende_termijnen('jeugd-beslissen') limit 1`.execute(trx);
      expect(Object.keys(rows[0] ?? {})).toEqual(['begindag', 'gevraagd_op', 'uiterlijk', 'aangevuld_op', 'aantal']);
      await m0132.up(trx);
      await vraag(trx, aanvraag);
    });
  });
});
