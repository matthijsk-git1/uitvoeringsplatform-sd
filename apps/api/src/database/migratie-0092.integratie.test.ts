import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { HERVERDEELREDENEN } from '../herverdeling/domain/reden.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0092 from './migraties/0092-inkomen-behandelen.js';
import type { Schema } from './schema.js';

// Migratie 0092 (R-072 van inkomen; ADR-0050): wie een aanvraag bijzondere bijstand heeft. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011).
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

const wijsToe = (
  trx: Transaction<Schema>,
  run: string,
  nummer: number,
  reden: string | null = null,
  toelichting: string | null = null,
) =>
  trx
    .insertInto('inkomenstoewijzing')
    .values({
      aanvraag: `IA-${run}`,
      nummer,
      consulent: `u-${nummer}`,
      reden,
      toelichting,
      actor: 'u-tessa',
      tijdstip: '2027-02-09T09:00:00Z',
    })
    .execute();

const pakOp = (trx: Transaction<Schema>, run: string, nummer: number) =>
  trx
    .insertInto('inkomensoppakking')
    .values({ aanvraag: `IA-${run}`, nummer, tijdstip: '2027-02-09T10:00:00Z' })
    .execute();

describe('migratie 0092: een aanvraag bijzondere bijstand toewijzen en oppakken', () => {
  it('de eerste toewijzing heeft geen reden, elke volgende een uit de lijst van de code', async () => {
    await inTransactie(async (trx, run) => {
      expect(await fout(trx, () => wijsToe(trx, run, 1, 'afwezig'))).toContain('reden_geldig');
      await wijsToe(trx, run, 1);
      expect(await fout(trx, () => wijsToe(trx, run, 1))).toContain('inkomenstoewijzing_pkey');
      expect(await fout(trx, () => wijsToe(trx, run, 2))).toContain('reden_geldig');
      expect(await fout(trx, () => wijsToe(trx, run, 2, 'verzonnen'))).toContain('reden_geldig');
      expect(await fout(trx, () => wijsToe(trx, run, 2, 'anders'))).toContain('toelichting_geldig');
      for (const [i, reden] of HERVERDEELREDENEN.entries()) await wijsToe(trx, run, i + 2, reden, 'Synthetisch');
    });
  });

  it('oppakken hoort bij een toewijzing die er is, en kan één keer', async () => {
    await inTransactie(async (trx, run) => {
      expect(await fout(trx, () => pakOp(trx, run, 1))).toContain('inkomensoppakking_toewijzing');
      await wijsToe(trx, run, 1);
      await pakOp(trx, run, 1);
      expect(await fout(trx, () => pakOp(trx, run, 1))).toContain('inkomensoppakking_pkey');
    });
  });

  it('Inkomen leest en voegt toe, het teambeheer ziet alleen bij wie nog werk ligt; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht
      from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomenstoewijzing', 'inkomensoppakking', 'inkomen_open_werk']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p)
        or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r || '_vlietdorp', t, p))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensoppakking INSERT',
      'inkomen inkomensoppakking SELECT',
      'inkomen inkomenstoewijzing INSERT',
      'inkomen inkomenstoewijzing SELECT',
      'teambeheer inkomen_open_werk SELECT',
      'vernietiger inkomensoppakking DELETE',
      'vernietiger inkomensoppakking SELECT',
      'vernietiger inkomenstoewijzing DELETE',
      'vernietiger inkomenstoewijzing SELECT',
    ]);
    const { rows: kolommen } = await sql<{ kolom: string }>`
      select r || ' ' || c.table_name || '.' || c.column_name as kolom
      from information_schema.columns c, unnest(array['inkomen', 'teambeheer']) r
      where c.table_schema = 'public' and (r, c.table_name) in (
          ('teambeheer', 'inkomen_open_werk'), ('inkomen', 'team'), ('inkomen', 'teamlid'),
          ('inkomen', 'medewerker'), ('inkomen', 'inkomenskennisgeving'))
        and has_column_privilege(r || '_vlietdorp', c.table_name, c.column_name, 'SELECT')
      order by 1`.execute(db);
    expect(kolommen.map((k) => k.kolom)).toEqual([
      'inkomen inkomenskennisgeving.bericht',
      'inkomen inkomenskennisgeving.uitkomst',
      'inkomen medewerker.id',
      'inkomen medewerker.weergavenaam',
      'inkomen team.domein',
      'inkomen team.id',
      'inkomen team.naam',
      'inkomen teamlid.medewerker',
      'inkomen teamlid.rol',
      'inkomen teamlid.team',
      'teambeheer inkomen_open_werk.consulent',
      'teambeheer inkomen_open_werk.team',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een toewijzing is, en neemt de rechten terug', async () => {
    await inTransactie(async (trx, run) => {
      await wijsToe(trx, run, 1);
      await m0092.up(trx);
      expect(await fout(trx, () => m0092.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomenstoewijzing cascade`.execute(trx);
      await m0092.down(trx);
      await m0092.down(trx);
      const { rows } = await sql<{ over: boolean }>`
        select has_column_privilege('inkomen_vlietdorp', 'teamlid', 'medewerker', 'SELECT') as over`.execute(trx);
      expect(rows[0]?.over).toBe(false);
      await m0092.up(trx);
      await wijsToe(trx, run, 1);
    });
  });
});
