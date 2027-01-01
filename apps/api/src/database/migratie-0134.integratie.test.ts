import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0134 from './migraties/0134-jeugd-aanvulling-en-niet-behandelen.js';
import type { Schema } from './schema.js';

// Migratie 0134 (R-094 in docs/context/jeugd/regels.md; ADR-0055): de vraag om aanvulling bij Jeugd, wat er binnenkwam, de nieuwe soort bericht, de
// uitkomst `niet behandelen`, en de aanvulling in `lopende_termijnen` (R-077). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag jeugdhulp `JA-0134` van `ouder-0134`. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetJeugdaanvraagKlaar(trx, '0134');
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

const TIJDSTIP = '2027-02-15T09:00:00Z';
const VAN = { aanvraag: 'JA-0134', volgnummer: 1, actor: 'u-0134', tijdstip: TIJDSTIP };
const vraag = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('jeugdaanvulverzoek')
    .values({
      ...VAN,
      stukken: ['Synthetisch verslag'],
      gevraagd_op: '2027-02-15',
      uiterlijk: '2027-03-08',
      kanaal: 'portaal',
      ...anders,
    })
    .execute();
const ontvangst = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('jeugdaanvulontvangst')
    .values({ ...VAN, stuk: 1, ontvangen_op: '2027-02-15', weg: 'telefoon', ...anders })
    .execute();
const bericht = (trx: Transaction<Schema>, soort: string) =>
  sql`insert into jeugdbericht (id, aanvraag, persoon, soort, inhoud, datum, toegankelijk_op)
    values ('B-0134', 'JA-0134', 'ouder-0134', ${soort}, '{}', '2027-03-08', ${TIJDSTIP})`.execute(trx);
const concept = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('jeugdbesluitconcept')
    .values({
      aanvraag: 'JA-0134',
      versie: 1,
      uitkomst: 'niet behandelen',
      motivering: 'Synthetische motivering',
      actor: 'u-0134',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();
/** Dat de consulent de brief wilde openen. */
const opening = (trx: Transaction<Schema>, id: string, tijdstip: string, anders: object = {}) =>
  trx
    .insertInto('jeugdbevoegdheid')
    .values({
      id,
      ouder: 'ouder-0134',
      jeugdige: 'kind-0134',
      aanvraag: 'JA-0134',
      handeling: 'aanvulbrief openen',
      bron: 'test',
      antwoord: 'eenhoofdig ouderlijk gezag',
      in_onderzoek: false,
      uitkomst: 'bevoegd',
      tijdstip,
      ...anders,
    })
    .execute();

describe('migratie 0134: om aanvulling vragen en niet behandelen bij Jeugd', () => {
  it('alleen de app-rol kan erbij: lezen en toevoegen', async () => {
    const { rows } = await sql<{ recht: string }>`
      select t || ': ' || r || ' ' || lower(p) as recht
      from unnest(array['jeugdaanvulverzoek', 'jeugdaanvulontvangst']) with ordinality x(t, o),
        unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q),
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality z(p, s)
      where has_table_privilege(r || '_vlietdorp', t, p) order by o, q, s`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(
      ['jeugdaanvulverzoek', 'jeugdaanvulontvangst'].flatMap((t) => [`${t}: app select`, `${t}: app insert`]),
    );
    const { rows: functie } = await sql<{ rol: string }>`
      select r as rol from unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) r
      where has_function_privilege(r || '_vlietdorp', 'lopende_termijnen(text)', 'EXECUTE')`.execute(db);
    expect(functie).toEqual([{ rol: 'teambeheer' }]);
  });

  it('een vraag en een stuk kloppen elk met hun dagen', async () => {
    await inTransactie(async (trx) => {
      const fout = (leg: typeof vraag, anders: object = {}) => foutVan(trx, () => leg(trx, anders));
      expect(await fout(vraag, { stukken: Array(10).fill('stuk') })).toBe('');
      for (const stukken of [[], Array(11).fill('stuk'), ['verslag', '']]) {
        expect(await fout(vraag, { stukken })).toMatch(/stukken_gevuld/);
      }
      expect(await fout(vraag, { kanaal: 'balie' })).toMatch(/kanaal_geldig/);
      expect(await fout(vraag, { uiterlijk: '2027-02-15' })).toMatch(/tijd_om_aan_te_vullen/);
      expect(await fout(vraag, { gevraagd_op: '2027-02-14' })).toMatch(/dag_van_vragen/);
      expect(await fout(vraag, { volgnummer: 0 })).toMatch(/volgnummer_geldig/);
      expect(await fout(ontvangst)).toMatch(/jeugdaanvulontvangst_fk/);
      await vraag(trx);
      expect(await fout(vraag)).toMatch(/jeugdaanvulverzoek_pk/);
      expect(await fout(vraag, { volgnummer: 2 })).toBe('');
      expect(await fout(ontvangst, { weg: 'portaal' })).toMatch(/weg_geldig/);
      expect(await fout(ontvangst, { stuk: 0 })).toMatch(/stuk_geldig/);
      expect(await fout(ontvangst, { ontvangen_op: '2027-02-16' })).toMatch(/niet_in_de_toekomst/);
      await ontvangst(trx);
      expect(await fout(ontvangst)).toMatch(/jeugdaanvulontvangst_pk/);
    });
  });

  it('een bericht `aanvulling gevraagd` kan, en niet behandelen heeft geen gegevens van een toekenning of een afwijzing', async () => {
    await inTransactie(async (trx) => {
      expect(await foutVan(trx, () => bericht(trx, 'aanvulling gevraagd'))).toBe('');
      expect(await foutVan(trx, () => bericht(trx, 'iets anders'))).toMatch(/soort_geldig/);
      const fout = (anders: object = {}) => foutVan(trx, () => concept(trx, anders));
      expect(await fout()).toBe('');
      expect(await fout({ ingangsdatum: '2027-04-01' })).toMatch(/past_bij_uitkomst/);
      expect(await fout({ afwijzingsgronden: ['andere wet'], gevraagd_op: [] })).toMatch(/past_bij_uitkomst/);
      expect(await fout({ uitkomst: 'doorsturen' })).toMatch(/past_bij_uitkomst/);
      expect(await fout({ uitkomst: 'afwijzing', afwijzingsgronden: ['andere wet'], gevraagd_op: [] })).toBe('');
      expect(await fout({ uitkomst: 'toekenning', ingangsdatum: '2027-04-01' })).toBe('');
    });
  });

  it('de lopende termijnen noemen de laatste vraag en de perioden van uitstel', async () => {
    await inTransactie(async (trx) => {
      // Een dag die geen andere test gebruikt.
      await sql`update jeugdaanvraag set datum_van_ontvangst = '2019-02-08', ontvangen_op = '2019-02-08T09:15:00Z' where id = 'JA-0134'`.execute(
        trx,
      );
      const regel = async () =>
        (
          await sql<
            Record<string, unknown>
          >`select gevraagd_op::text, uiterlijk::text, aangevuld_op::text, uitstel, aantal
            from lopende_termijnen('jeugd-beslissen') where begindag = '2019-02-08'`.execute(trx)
        ).rows;
      const leeg = { gevraagd_op: null, uiterlijk: null, aangevuld_op: null, uitstel: [], aantal: 1 };
      expect(await regel()).toEqual([leeg]);

      // Per post telt de vraag pas als de brief openging, en niet toen dat werd geweigerd of bij een eerdere vraag.
      await vraag(trx, { kanaal: 'post', stukken: ['Synthetisch verslag', 'Synthetisch plan'] });
      await opening(trx, 'JV-0134-1', '2027-02-15T08:00:00Z');
      await opening(trx, 'JV-0134-2', '2027-02-16T09:00:00Z', { uitkomst: 'niet bevoegd' });
      await opening(trx, 'JV-0134-3', '2027-02-16T09:30:00Z', { handeling: 'reactiebrief openen' });
      expect(await regel()).toEqual([leeg]);
      // 's Nachts in Nederland: de 18e.
      await opening(trx, 'JV-0134-4', '2027-02-17T23:30:00Z');
      await opening(trx, 'JV-0134-5', '2027-02-20T09:00:00Z');
      const gevraagd = { ...leeg, gevraagd_op: '2027-02-18', uiterlijk: '2027-03-08' };
      expect(await regel()).toEqual([gevraagd]);

      // Compleet met het laatste stuk.
      const op = (dag: string) => ({ ontvangen_op: dag, tijdstip: '2027-02-25T09:00:00Z' });
      await ontvangst(trx, { stuk: 2, ...op('2027-02-24') });
      expect(await regel()).toEqual([gevraagd]);
      await ontvangst(trx, op('2027-02-22'));
      expect(await regel()).toEqual([{ ...gevraagd, aangevuld_op: '2027-02-24' }]);

      const uitstel = {
        ingestemd_op: '2027-02-15',
        weg: 'e-mail',
        eerste_dag: '2027-03-01',
        laatste_dag: '2027-03-07',
      };
      await trx
        .insertInto('jeugdbeslisuitstel')
        .values({ ...VAN, ...uitstel })
        .execute();
      const perioden = [{ eersteDag: '2027-03-01', laatsteDag: '2027-03-07' }];
      expect(await regel()).toEqual([{ ...gevraagd, aangevuld_op: '2027-02-24', uitstel: perioden }]);

      // Alleen de laatste vraag telt.
      await vraag(trx, {
        volgnummer: 2,
        gevraagd_op: '2027-03-09',
        uiterlijk: '2027-03-23',
        tijdstip: '2027-03-09T09:00:00Z',
      });
      const laatste = { ...leeg, gevraagd_op: '2027-03-09', uiterlijk: '2027-03-23', uitstel: perioden };
      expect(await regel()).toEqual([laatste]);
    });
  });

  it('ook bij de Wmo noemen ze de aanvulling en het uitstel', async () => {
    await inTransactie(async (trx) => {
      await sql`insert into melding (id, meldingsdatum, status, team) values ('M-0134', '2019-01-11', 'in behandeling', 'standaard')`.execute(
        trx,
      );
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0134', 'M-0134', 'begeleiding', '2019-02-09', 'portaal', '2019-02-09T09:15:00Z')`.execute(trx);
      const bij = { aanvraag: 'A-0134', actor: 'C-15', tijdstip: TIJDSTIP };
      await trx
        .insertInto('aanvulverzoek')
        .values({
          ...bij,
          stukken: ['Synthetische offerte'],
          gevraagd_op: '2027-02-15',
          uiterlijk: '2027-02-24',
          kanaal: 'post',
        })
        .execute();
      await trx
        .insertInto('beslisuitstel')
        .values({
          ...bij,
          volgnummer: 1,
          ingestemd_op: '2027-02-15',
          weg: 'brief',
          eerste_dag: '2027-02-15',
          laatste_dag: '2027-02-16',
        })
        .execute();
      const regel = async () =>
        (
          await sql`select gevraagd_op::text, uiterlijk::text, aangevuld_op::text, uitstel from lopende_termijnen('wmo-beslissen')
            where begindag = '2019-02-09'`.execute(trx)
        ).rows;
      const verwacht = {
        gevraagd_op: '2027-02-15',
        uiterlijk: '2027-02-24',
        aangevuld_op: null,
        uitstel: [{ eersteDag: '2027-02-15', laatsteDag: '2027-02-16' }],
      };
      expect(await regel()).toEqual([verwacht]);
      await trx
        .insertInto('aanvulontvangst')
        .values({ ...bij, stuk: 1, ontvangen_op: '2027-02-15', weg: 'balie' })
        .execute();
      expect(await regel()).toEqual([{ ...verwacht, aangevuld_op: '2027-02-15' }]);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er om een aanvulling is gevraagd', async () => {
    await inTransactie(async (trx) => {
      await m0134.up(trx);
      // Ook wat andere tests in deze database achterlieten.
      await sql`truncate jeugdaanvulverzoek cascade`.execute(trx);
      await sql`delete from jeugdkennisgeving where bericht in (select id from jeugdbericht where soort = 'aanvulling gevraagd')`.execute(
        trx,
      );
      await sql`delete from jeugdbericht where soort = 'aanvulling gevraagd'`.execute(trx);
      await sql`truncate jeugdbesluitconcept cascade`.execute(trx);
      await sql`savepoint vol`.execute(trx);
      await vraag(trx);
      expect(await foutVan(trx, () => m0134.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`rollback to savepoint vol`.execute(trx);
      await m0134.down(trx);
      await m0134.down(trx);
      expect(await foutVan(trx, () => concept(trx))).toMatch(/past_bij_uitkomst/);
      const { rows } = await sql`select * from lopende_termijnen('jeugd-beslissen') limit 1`.execute(trx);
      expect(Object.keys(rows[0] ?? {}).at(-1)).toBe('dagen_uitstel');
      await m0134.up(trx);
      await vraag(trx);
    });
  });
});
