import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { INKOMENSBERICHTSOORTEN } from '../inkomen/application/inkomensbericht.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0091 from './migraties/0091-inkomensbericht.js';
import type { Schema } from './schema.js';

// Migratie 0091 (R-060 van inkomen; ADR-0031; ADR-0050): een bericht in het portaal en de kennisgeving erbij. Als beheerrol in een transactie die altijd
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

const voegBerichtToe = (
  trx: Transaction<Schema>,
  run: string,
  over: { id?: string; soort?: string; inhoud?: string } = {},
) =>
  trx
    .insertInto('inkomensbericht')
    .values({
      id: `B-${run}`,
      aanvraag: `IA-${run}`,
      soort: 'ontvangstbevestiging',
      inhoud: '{"synthetisch": true}',
      datum: '2027-04-05',
      toegankelijk_op: '2027-02-08T09:15:00Z',
      ...over,
    })
    .execute();

const voegPogingToe = (
  trx: Transaction<Schema>,
  run: string,
  uitkomst: string,
  reden: string | null,
  voorkeur: string | null = null,
) =>
  sql`insert into inkomenskennisgeving (bericht, tijdstip, uitkomst, reden, voorkeur)
    values (${`B-${run}`}, '2027-02-08T09:16:00Z', ${uitkomst}, ${reden}, ${voorkeur})`.execute(trx);

const teVersturen = async (trx: Transaction<Schema>, run: string) =>
  trx.selectFrom('inkomensbericht_voor_kennisgeving').selectAll().where('id', '=', `B-${run}`).execute();

describe('migratie 0091: berichten van Inkomen', () => {
  it('kent dezelfde soorten als de code, en van elke soort één per aanvraag', async () => {
    await inTransactie(async (trx, run) => {
      // Een besluit hoort bij een bekendmaking: zie de test van migratie 0099.
      for (const soort of INKOMENSBERICHTSOORTEN.filter((s) => s !== 'besluit'))
        await voegBerichtToe(trx, run, { id: soort + run, soort });
      expect(await fout(trx, () => voegBerichtToe(trx, run))).toContain('inkomensbericht_een_per_soort');
    });
  });

  it.each([
    ['een andere soort', { soort: 'herinnering' }, 'soort_geldig'],
    ['een inhoud die geen object is', { inhoud: '"tekst"' }, 'inhoud_is_object'],
  ])('weigert %s', async (_, over, verwacht) => {
    await inTransactie(async (trx, run) => {
      expect(await fout(trx, () => voegBerichtToe(trx, run, over))).toContain(`inkomensbericht_${verwacht}`);
    });
  });

  it('de kennisgever ziet voor wie en wanneer, zonder de inhoud en de aanvraag, tot er een afgeronde poging is', async () => {
    await inTransactie(async (trx, run) => {
      await voegBerichtToe(trx, run);
      await sql`insert into kennisgevingvoorkeur (id, persoon, adres, wil_kennisgeving, tijdstip)
        values (${`v-${run}`}, ${`p-${run}`}, 'nora@example.org', true, now())`.execute(trx);
      expect(await teVersturen(trx, run)).toEqual([
        {
          id: `B-${run}`,
          persoon: `p-${run}`,
          soort: 'ontvangstbevestiging',
          datum: '2027-04-05',
          toegankelijk_op: new Date('2027-02-08T09:15:00Z'),
        },
      ]);
      await voegPogingToe(trx, run, 'mislukt', 'mailserver', `v-${run}`);
      expect(await teVersturen(trx, run)).toHaveLength(1);
      await voegPogingToe(trx, run, 'verstuurd', null, `v-${run}`);
      expect(await teVersturen(trx, run)).toEqual([]);
      expect(await fout(trx, () => voegPogingToe(trx, run, 'niet verstuurd', 'geen adres'))).toContain(
        'inkomenskennisgeving_afgerond',
      );
    });
  });

  it.each([
    ['verstuurd zonder voorkeur', 'verstuurd', null],
    ['mislukt zonder reden', 'mislukt', null],
    ['een reden die alleen Jeugd kent', 'niet verstuurd', 'niet meer bevoegd'],
  ])('weigert een poging: %s', async (_, uitkomst, reden) => {
    await inTransactie(async (trx, run) => {
      await voegBerichtToe(trx, run);
      expect(await fout(trx, () => voegPogingToe(trx, run, uitkomst, reden))).toContain('uitkomst_geldig');
    });
  });

  it('Inkomen heeft de berichten, de kennisgever de pogingen en de view; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht
      from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensbericht', 'inkomenskennisgeving', 'inkomensbericht_voor_kennisgeving']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p)
        or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r || '_vlietdorp', t, p))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensbericht INSERT',
      'inkomen inkomensbericht SELECT',
      'inkomen inkomenskennisgeving SELECT',
      'kennisgever inkomensbericht_voor_kennisgeving SELECT',
      'kennisgever inkomenskennisgeving INSERT',
      'kennisgever inkomenskennisgeving SELECT',
      'vernietiger inkomensbericht DELETE',
      'vernietiger inkomensbericht SELECT',
      'vernietiger inkomenskennisgeving DELETE',
      'vernietiger inkomenskennisgeving SELECT',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een bericht is', async () => {
    await inTransactie(async (trx, run) => {
      await voegBerichtToe(trx, run);
      await m0091.up(trx);
      expect(await fout(trx, () => m0091.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensbericht cascade`.execute(trx);
      await m0091.down(trx);
      await m0091.down(trx);
      await m0091.up(trx);
      expect(await trx.selectFrom('inkomensbericht').select('id').execute()).toEqual([]);
    });
  });
});
