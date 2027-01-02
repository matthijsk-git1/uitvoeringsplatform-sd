import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0135 from './migraties/0135-doorsturen-en-sluiten.js';
import type { Schema } from './schema.js';

// Migratie 0135 (R-091 en R-092 in docs/context/wmo-aanvraag/regels.md; ADR-0055): doorsturen, sluiten en heropenen: wat de database zelf afdwingt,
// wat elke rol mag, en dat een gesloten zaak geen lopende termijn heeft. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de melding `M-0135` van de cliënt `P-0135`. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`insert into melding (id, meldingsdatum, status, team)
        values ('M-0135', '2019-02-08', 'in behandeling', 'standaard')`.execute(trx);
      await sql`with h as (insert into herkomst (soort) values ('invoer') returning id)
        insert into persoon (id, gegevens_herkomst) select 'P-0135', id from h`.execute(trx);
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

const VAN = { melding: 'M-0135', actor: 'C-15', tijdstip: '2027-02-10T09:00:00Z' };
const doorsturing = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('doorsturing')
    .values({
      ...VAN,
      soort: 'andere gemeente',
      naar: 'Gemeente Heuvelstad',
      doorgestuurd_op: '2027-02-10',
      reden: 'Synthetische reden',
      ...anders,
    })
    .execute();
const sluiting = (trx: Transaction<Schema>, anders: object = {}) =>
  trx
    .insertInto('zaaksluiting')
    .values({ ...VAN, volgnummer: 1, handeling: 'gesloten', reden: 'geen aanvraag gedaan', ...anders })
    .execute();
const heropening = (trx: Transaction<Schema>, anders: object = {}) =>
  sluiting(trx, { volgnummer: 2, handeling: 'heropend', reden: null, ...anders });
const bericht = (trx: Transaction<Schema>, soort: string, id = 'B-0135', melding: string | null = 'M-0135') =>
  sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op)
    values (${id}, 'P-0135', ${melding}, ${soort}, '{}', ${VAN.tijdstip})`.execute(trx);
const gesloten = async (trx: Transaction<Schema>) =>
  (await trx.selectFrom('gesloten_melding').select('reden').where('melding', '=', 'M-0135').execute()).map(
    (r) => r.reden,
  );

describe('migratie 0135: doorsturen, en sluiten zonder besluit', () => {
  it('de app-rol leest en voegt toe; de vernietiger verwijdert; de kennisgever ziet niet waarom er geen mail meer uitgaat', async () => {
    const { rows } = await sql<{ recht: string }>`
      select t || ': ' || r || ' ' || lower(p) as recht
      from unnest(array['doorsturing', 'zaaksluiting', 'gesloten_melding', 'bericht_zonder_mail']) with ordinality x(t, o),
        unnest(array['app', 'vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q),
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality z(p, s)
      where has_table_privilege(r || '_vlietdorp', t, p) order by o, q, s`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'doorsturing: app select',
      'doorsturing: app insert',
      'doorsturing: vernietiger delete',
      'zaaksluiting: app select',
      'zaaksluiting: app insert',
      'zaaksluiting: vernietiger delete',
      'gesloten_melding: app select',
      'bericht_zonder_mail: kennisgever select',
    ]);
    const { rows: kolommen } = await sql<{ recht: string }>`
      select r || ': ' || t || '.' || a.attname as recht
      from unnest(array['doorsturing', 'zaaksluiting', 'gesloten_melding']) with ordinality x(t, o)
        join pg_attribute a on a.attrelid = t::regclass and a.attnum > 0 and not a.attisdropped,
        unnest(array['vernietiger', 'kennisgever', 'ketenverzender', 'teambeheer', 'inkomen', 'betaler']) with ordinality y(r, q)
      where has_column_privilege(r || '_vlietdorp', t, a.attname, 'SELECT') order by o, q, a.attnum`.execute(db);
    expect(kolommen.map((r) => r.recht)).toEqual([
      'vernietiger: doorsturing.melding',
      'vernietiger: zaaksluiting.melding',
      'teambeheer: gesloten_melding.melding',
      'teambeheer: gesloten_melding.gesloten_op',
    ]);
  });

  it('één keer doorsturen per melding, naar een genoemde ontvanger en niet in de toekomst', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => doorsturing(trx, anders));
      expect(await fout()).toBe('');
      expect(await fout({ soort: 'andere instantie' })).toBe('');
      expect(await fout({ soort: 'aanbieder' })).toMatch(/soort_geldig/);
      expect(await fout({ naar: '' })).toMatch(/gevuld/);
      expect(await fout({ reden: '' })).toMatch(/gevuld/);
      expect(await fout({ doorgestuurd_op: '2027-02-11' })).toMatch(/niet_in_de_toekomst/);
      expect(await fout({ doorgestuurd_op: '2027-02-11', tijdstip: '2027-02-10T23:30:00Z' })).toBe('');
      expect(await fout({ melding: 'M-onbekend' })).toMatch(/fkey/);
      await doorsturing(trx);
      expect(await fout()).toMatch(/doorsturing_pk/);
    });
  });

  it('bij elke reden van sluiten horen haar eigen gegevens, en geen andere', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: object = {}) => foutVan(trx, () => sluiting(trx, anders));
      const laten = { laten_weten_op: '2027-02-09', weg: 'telefoon' };
      expect(await fout()).toBe('');
      expect(await fout({ reden: 'overleden' })).toBe('');
      expect(await fout({ reden: 'cliënt wil niet verder', ...laten })).toBe('');
      expect(await fout({ reden: 'dubbel', andere_zaak: 'M-1' })).toBe('');
      for (const anders of [
        { reden: null },
        { reden: 'iets anders' },
        { ...laten },
        { reden: 'overleden', andere_zaak: 'M-1' },
        { reden: 'cliënt wil niet verder' },
        { reden: 'cliënt wil niet verder', weg: 'telefoon' },
        { reden: 'cliënt wil niet verder', ...laten, andere_zaak: 'M-1' },
        { reden: 'dubbel' },
        { reden: 'dubbel', andere_zaak: 'M-1', ...laten },
        { bij_aanvraag: true },
      ]) {
        expect(await fout(anders), JSON.stringify(anders)).toMatch(/past_bij_reden/);
      }
      expect(await fout({ reden: 'cliënt wil niet verder', ...laten, weg: 'portaal' })).toMatch(/weg_geldig/);
      expect(await fout({ reden: 'cliënt wil niet verder', ...laten, laten_weten_op: '2027-02-11' })).toMatch(
        /niet_in_de_toekomst/,
      );
    });
  });

  it('sluiten en heropenen wisselen elkaar af, en de laatste telt', async () => {
    await inTransactie(async (trx) => {
      expect(await gesloten(trx)).toEqual([]);
      expect(await foutVan(trx, () => sluiting(trx, { volgnummer: 2 }))).toMatch(/om_en_om/);
      expect(await foutVan(trx, () => heropening(trx, { volgnummer: 1 }))).toMatch(/om_en_om/);
      await sluiting(trx);
      expect(await gesloten(trx)).toEqual(['geen aanvraag gedaan']);
      expect(await foutVan(trx, () => sluiting(trx))).toMatch(/zaaksluiting_pk/);
      expect(await foutVan(trx, () => heropening(trx, { reden: 'overleden' }))).toMatch(/past_bij_reden/);
      await heropening(trx, { bij_aanvraag: true });
      expect(await gesloten(trx)).toEqual([]);
      await sluiting(trx, { volgnummer: 3, reden: 'overleden' });
      expect(await gesloten(trx)).toEqual(['overleden']);
    });
  });

  it('zonder mail blijft alleen een bericht bij een zaak die nu gesloten is omdat de cliënt is overleden', async () => {
    await inTransactie(async (trx) => {
      await bericht(trx, 'zaak gesloten');
      const zonderMail = async () =>
        (await trx.selectFrom('bericht_zonder_mail').selectAll().where('bericht', '=', 'B-0135').execute()).length;
      await sluiting(trx);
      expect(await zonderMail()).toBe(0);
      await heropening(trx);
      await sluiting(trx, { volgnummer: 3, reden: 'overleden' });
      expect(await zonderMail()).toBe(1);
      await heropening(trx, { volgnummer: 4 });
      expect(await zonderMail()).toBe(0);
    });
  });

  it('een gesloten zaak heeft geen lopende termijn, en na heropenen weer wel', async () => {
    await inTransactie(async (trx) => {
      const lopend = async (termijn: string, begindag: string) =>
        (
          await sql<{
            aantal: number;
          }>`select coalesce(sum(aantal), 0)::int as aantal from lopende_termijnen(${termijn})
            where begindag = ${begindag}`.execute(trx)
        ).rows[0]?.aantal;
      const voor = (await lopend('wmo-onderzoek', '2019-02-08')) ?? 0;
      await sluiting(trx);
      expect(await lopend('wmo-onderzoek', '2019-02-08')).toBe(voor - 1);
      await heropening(trx);
      expect(await lopend('wmo-onderzoek', '2019-02-08')).toBe(voor);

      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0135', 'M-0135', 'begeleiding', '2019-03-08', 'portaal', '2019-03-08T09:15:00Z')`.execute(trx);
      const beslissen = (await lopend('wmo-beslissen', '2019-03-08')) ?? 0;
      await sluiting(trx, { volgnummer: 3, reden: 'overleden' });
      expect(await lopend('wmo-beslissen', '2019-03-08')).toBe(beslissen - 1);
    });
  });

  it('de tellingen voor de beheerder slaan een gesloten of doorgestuurde zaak over, tot ze weer opengaat', async () => {
    await inTransactie(async (trx) => {
      await sql`insert into voorziening (id, naam) values ('proef-0135', 'Proef')`.execute(trx);
      await sql`insert into aanbieder (id, naam, agb_code) values ('proef-0135', 'Proef', '00000135')`.execute(trx);
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0135', 'M-0135', 'proef-0135', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await sql`insert into conceptbeschikking (aanvraag, volgnummer, motivering, ingangsdatum, opgeslagen_door, opgeslagen_op)
        values ('A-0135', 1, 'Synthetisch', '2027-03-01', 'C-15', ${VAN.tijdstip})`.execute(trx);
      await sql`insert into verslag (id, melding) values ('V-0135', 'M-0135')`.execute(trx);
      await sql`insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_aan, verstrekt_door)
        values ('V-0135', 1, '2027-02-01T09:00:00Z', 'P-0135', 'C-15')`.execute(trx);
      await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op, toets, functie, aanbieder, categorie, code)
        values ('A-0135', 1, 1, 'C-15', ${VAN.tijdstip}, 'nooit', 'proef-0135', 'proef-0135', '02', 'PROEF')`.execute(
        trx,
      );
      const getal = async (vraag: ReturnType<typeof sql<{ aantal: number }>>) =>
        Number((await vraag.execute(trx)).rows[0]?.aantal ?? 0);
      const nooit = () =>
        getal(sql`select coalesce(sum(aantal), 0) as aantal from aangeboden_per_toets() where toets = 'nooit'`);
      const tellingen = async () => [
        await getal(
          sql`select coalesce(sum(aantal), 0) as aantal from aangeboden_ondertekening where functie = 'proef-0135'`,
        ),
        await getal(
          sql`select coalesce(sum(aantal), 0) as aantal from aangeboden_product where voorziening = 'proef-0135'`,
        ),
        await getal(
          sql`select zonder_besluit as aantal from aanvraag_per_voorziening where voorziening = 'proef-0135'`,
        ),
        // Ook van andere tests: daarom het verschil.
        (await nooit()) - voor,
      ];
      const voor = (await nooit()) - 1;
      expect(await tellingen()).toEqual([1, 1, 1, 1]);
      await sluiting(trx, { reden: 'overleden' });
      expect(await tellingen()).toEqual([0, 0, 0, 0]);
      await heropening(trx);
      expect(await tellingen()).toEqual([1, 1, 1, 1]);
      await doorsturing(trx);
      expect(await tellingen()).toEqual([0, 0, 0, 0]);
    });
  });

  it('een bericht over doorsturen of sluiten heeft een melding, en over doorsturen gaat er één', async () => {
    await inTransactie(async (trx) => {
      for (const soort of ['doorgestuurd', 'zaak gesloten']) {
        expect(await foutVan(trx, () => bericht(trx, soort))).toBe('');
        expect(await foutVan(trx, () => bericht(trx, soort, 'B-0135', null))).toMatch(/einde_bij_melding/);
      }
      expect(await foutVan(trx, () => bericht(trx, 'zaak heropend'))).toMatch(/bericht_soort_geldig/);
      await bericht(trx, 'zaak gesloten', 'B-0135-1');
      await bericht(trx, 'zaak gesloten', 'B-0135-2');
      await bericht(trx, 'doorgestuurd', 'B-0135-3');
      expect(await foutVan(trx, () => bericht(trx, 'doorgestuurd'))).toMatch(/bericht_doorsturing_per_melding/);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er een zaak is doorgestuurd of gesloten, en laat de termijnen heel', async () => {
    await inTransactie(async (trx) => {
      const functie = async () =>
        (
          await sql<{
            tekst: string;
          }>`select pg_get_functiondef('lopende_termijnen(text)'::regprocedure) as tekst`.execute(trx)
        ).rows[0]?.tekst;
      const na = await functie();
      await m0135.up(trx);
      expect(await functie()).toBe(na);
      await sql`savepoint vol`.execute(trx);
      await doorsturing(trx);
      expect(await foutVan(trx, () => m0135.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`rollback to savepoint vol`.execute(trx);
      // Ook wat andere tests in deze database achterlieten.
      await sql`truncate doorsturing, zaaksluiting`.execute(trx);
      await bericht(trx, 'doorgestuurd');
      await m0135.down(trx);
      await m0135.down(trx);
      expect(await functie()).not.toContain('gesloten_melding');
      expect(await foutVan(trx, () => bericht(trx, 'zaak gesloten', 'B-0135-2'))).toMatch(/bericht_soort_geldig/);
      await m0135.up(trx);
      expect(await functie()).toBe(na);
      await sluiting(trx);
    });
  });
});
