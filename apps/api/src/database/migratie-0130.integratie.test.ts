import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0130 from './migraties/0130-reactie-en-uitstel.js';
import type { Schema } from './schema.js';

// Migratie 0130 (R-089 in docs/context/wmo-aanvraag/regels.md; ADR-0055): de vraag om een reactie, de reactie, uitstel met instemming en de nieuwe
// soort bericht: wat de database zelf afdwingt en wat elke rol mag. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `A-0130` van de cliënt `P-0130`. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`insert into melding (id, meldingsdatum, status, team)
        values ('M-0130', '2027-01-11', 'in behandeling', 'standaard')`.execute(trx);
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0130', 'M-0130', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await sql`with h as (insert into herkomst (soort) values ('invoer') returning id)
        insert into persoon (id, gegevens_herkomst) select 'P-0130', id from h`.execute(trx);
      await werk(trx);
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
const VAN = { aanvraag: 'A-0130', volgnummer: 1, actor: 'C-15', tijdstip: TIJDSTIP };
const vraag = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('reactieverzoek')
    .values({
      ...VAN,
      afwijking: 'Synthetische afwijking',
      gevraagd_op: '2027-02-10',
      uiterlijk: '2027-02-17',
      kanaal: 'portaal',
      ...anders,
    })
    .execute();
const reactie = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('reactie_op_verzoek')
    .values({ ...VAN, gereageerd_op: '2027-02-10', weg: 'telefoon', inhoud: 'Synthetische reactie', ...anders })
    .execute();
const uitstel = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('beslisuitstel')
    .values({
      ...VAN,
      ingestemd_op: '2027-02-10',
      weg: 'e-mail',
      eerste_dag: '2027-02-10',
      laatste_dag: '2027-02-10',
      ...anders,
    })
    .execute();
const bericht = (trx: Transaction<Schema>, id: string, soort: string, tot: string | null, melding: string | null) =>
  sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, reactie_tot)
    values (${id}, 'P-0130', ${melding}, ${soort}, ${JSON.stringify({ uiterlijk: tot })}, ${TIJDSTIP}, ${tot})`.execute(
    trx,
  );

describe('migratie 0130: eerst laten reageren, en uitstel met instemming', () => {
  it('de app-rol leest en voegt toe; de vernietiger verwijdert, en leest alleen welke aanvraag', async () => {
    const { rows } = await sql<{ recht: string }>`
      select t || ': ' || r || ' ' || lower(p) as recht
      from unnest(array['reactieverzoek', 'reactie_op_verzoek', 'beslisuitstel']) with ordinality x(t, o),
        unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q),
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality z(p, s)
      where has_table_privilege(r || '_vlietdorp', t, p) order by o, q, s`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(
      ['reactieverzoek', 'reactie_op_verzoek', 'beslisuitstel'].flatMap((t) => [
        `${t}: app select`,
        `${t}: app insert`,
        `${t}: vernietiger delete`,
      ]),
    );
    const { rows: kolommen } = await sql<{ kolom: string }>`
      select t || '.' || a.attname as kolom from unnest(array['reactieverzoek', 'reactie_op_verzoek', 'beslisuitstel']) with ordinality x(t, o)
        join pg_attribute a on a.attrelid = t::regclass and a.attnum > 0 and not a.attisdropped
      where has_column_privilege('vernietiger_vlietdorp', t, a.attname, 'SELECT') order by o, a.attnum`.execute(db);
    expect(kolommen.map((r) => r.kolom)).toEqual([
      'reactieverzoek.aanvraag',
      'reactie_op_verzoek.aanvraag',
      'beslisuitstel.aanvraag',
    ]);
    const { rows: datum } = await sql<{ mag: boolean }>`
      select has_column_privilege('kennisgever_vlietdorp', 'bericht', 'reactie_tot', 'SELECT') as mag`.execute(db);
    expect(datum).toEqual([{ mag: true }]);
  });

  it('een vraag heeft een tekst, een dag in Nederlandse tijd, en een laatste dag erna', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object) => foutVan(trx, () => vraag(trx, anders));
      expect(await fout({})).toBe('');
      expect(await fout({ kanaal: 'post' })).toBe('');
      expect(await fout({ kanaal: 'balie' })).toMatch(/kanaal_geldig/);
      expect(await fout({ afwijking: ' ' })).toMatch(/afwijking_gevuld/);
      expect(await fout({ uiterlijk: '2027-02-10' })).toMatch(/tijd_om_te_reageren/);
      expect(await fout({ gevraagd_op: '2027-02-09' })).toMatch(/dag_van_vragen/);
      expect(await fout({ gevraagd_op: '2027-02-11', tijdstip: '2027-02-10T23:30:00Z' })).toBe('');
      expect(await fout({ aanvraag: 'A-onbekend' })).toMatch(/fkey/);
    });
  });

  it('hoogstens één reactie per vraag, op een bekende manier en niet in de toekomst', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => reactie(trx, anders));
      expect(await fout()).toMatch(/reactie_op_verzoek_fk/);
      await vraag(trx);
      expect(await fout({ weg: 'portaal' })).toMatch(/weg_geldig/);
      expect(await fout({ inhoud: '' })).toMatch(/inhoud_gevuld/);
      expect(await fout({ gereageerd_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst/);
      await reactie(trx);
      expect(await fout()).toMatch(/reactie_op_verzoek_pk/);
    });
  });

  it('uitstel: schriftelijk, na de instemming, en van voor naar achter', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object) => foutVan(trx, () => uitstel(trx, anders));
      expect(await fout({})).toBe('');
      expect(await fout({ weg: 'brief', laatste_dag: '2027-03-31' })).toBe('');
      expect(await fout({ weg: 'telefoon' })).toMatch(/weg_geldig/);
      expect(await fout({ ingestemd_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst|na_instemming/);
      expect(await fout({ eerste_dag: '2027-02-09' })).toMatch(/na_instemming/);
      expect(await fout({ eerste_dag: '2027-02-11' })).toMatch(/einde_na_begin/);
    });
  });

  it('een bericht `reactie gevraagd` heeft een melding en een laatste dag; een ander bericht geen laatste dag', async () => {
    await inTransactie(async (trx) => {
      const fout = (soort: string, tot: string | null, melding: string | null = 'M-0130') =>
        foutVan(trx, () => bericht(trx, 'B-0130', soort, tot, melding));
      expect(await fout('reactie gevraagd', '2027-02-17')).toBe('');
      expect(await fout('reactie gevraagd', null)).toMatch(/reactie_bij_soort/);
      expect(await fout('reactie gevraagd', '2027-02-17', null)).toMatch(/reactie_bij_soort/);
      expect(await fout('aanvraag ingetrokken', '2027-02-17')).toMatch(/reactie_bij_soort/);
      expect(await fout('aanvraag ingetrokken', null)).toBe('');
      expect(await fout('iets anders', null)).toMatch(/bericht_soort_geldig/);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er iets is vastgelegd, en een bericht houdt zijn dag', async () => {
    await inTransactie(async (trx) => {
      await sql`truncate reactieverzoek, beslisuitstel cascade`.execute(trx);
      // De soort van migratie 0133 kent 0130 niet.
      await sql`delete from kennisgevingverzending
        where bericht in (select id from bericht where soort = 'aanvulling gevraagd')`.execute(trx);
      await sql`delete from bericht where soort = 'aanvulling gevraagd'`.execute(trx);
      await m0130.up(trx);
      for (const leg of [vraag, uitstel]) {
        await sql`savepoint vol`.execute(trx);
        await leg(trx);
        expect(await foutVan(trx, () => m0130.down(trx))).toContain('de tabellen gaan niet weg');
        await sql`rollback to savepoint vol`.execute(trx);
      }
      await bericht(trx, 'B-0130', 'reactie gevraagd', '2027-02-17', 'M-0130');
      await m0130.down(trx);
      await m0130.down(trx);
      await m0130.up(trx);
      await vraag(trx);
      const { rows } = await sql`select reactie_tot::text from bericht where id = 'B-0130'`.execute(trx);
      expect(rows).toEqual([{ reactie_tot: '2027-02-17' }]);
    });
  });
});
