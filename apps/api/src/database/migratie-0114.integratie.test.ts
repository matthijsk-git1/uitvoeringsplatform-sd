import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BESLOTEN_OP,
  maakInkomenLeeg,
  zetBijstandsaanvraagKlaar,
  zetInkomensbesluit,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0114 from './migraties/0114-dossier-inkomen-vernietigen.js';
import * as m0115 from './migraties/0115-verzenddag-verbeteren.js';
import * as m0116 from './migraties/0116-stuk-na-het-besluit.js';
import * as m0138 from './migraties/0138-partner-bij-bijstand.js';
import type { Schema } from './schema.js';

// Migratie 0114 (R-073 van inkomen; ADR-0041 en ADR-0050, aanvulling 2026-12-27; V-I32): wat `vernietiger_<gemeente>` van een dossier bijzondere bijstand mag, de
// verklaring per domein, en draagkracht zonder dossier. Als beheerrol in een transactie die altijd teruggaat (LES-0011). Synthetische gegevens.
const ROL = 'vernietiger_vlietdorp';
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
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

const VERKLARING = {
  zaak: 'IA-proef-0114',
  domein: 'inkomen',
  categorie: '8.1',
  omschrijving: 'Synthetisch',
  bewaartermijn_jaren: 10 as number | null,
  bewaartermijn_weken: null as number | null,
  grondslag: 'Synthetisch',
  laatste_wijziging: '2027-06-10',
  vroegste_dag: '2037-06-10',
  aanleiding: 'termijn verstreken',
  akkoord_door: 'u-tessa',
  akkoord_op: '2037-06-11T09:00:00Z',
  vernietigd_op: '2037-06-12T09:00:00Z',
  systeem: 'proef',
  versie: 'proef',
  wijze: 'Synthetisch',
  aantal_documenten: 0,
};
const verklaar = (trx: Transaction<Schema>, anders: Partial<typeof VERKLARING> = {}) =>
  trx
    .insertInto('vernietigingsverklaring')
    .values({ ...VERKLARING, ...anders })
    .execute();

const VANAF = '2027-02-01';
const zonderDossier = (trx: Transaction<Schema>, aanvraag: string) =>
  sql`select draagkracht_zonder_dossier(${aanvraag})`.execute(trx);

/** Twee dossiers van één inwoner die draagkracht delen: het eerste stelde haar vast, allebei verbruikten ze. */
async function deelDraagkracht(trx: Transaction<Schema>) {
  const { aanvraag: eerste, team, persoon } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
  const { aanvraag: tweede } = await zetBijstandsaanvraagKlaar(trx, randomUUID(), { team, persoon, dag: '2027-06-14' });
  const periode = { persoon, vanaf: VANAF };
  await trx
    .insertInto('draagkrachtperiode')
    .values({ ...periode, tot_en_met: '2028-01-31' })
    .execute();
  for (const [aanvraag, volgnummer, bedrag, verbruikt] of [
    [eerste, 1, 37_404, 10_500],
    [tweede, 2, 30_000, 5_000],
  ] as const) {
    await zetInkomensbesluit(trx, aanvraag);
    await trx
      .insertInto('draagkrachtvaststelling')
      .values({
        ...periode,
        volgnummer,
        bedrag,
        reden: volgnummer === 1 ? null : 'Synthetisch',
        aanvraag,
        berekening: 1,
        actor: 'u-ines',
        tijdstip: BESLOTEN_OP,
      })
      .execute();
    await trx
      .insertInto('draagkrachtverbruik')
      .values({ ...periode, aanvraag, besluit: 1, nummer: 0, bedrag: verbruikt, herkomst: null })
      .execute();
  }
  await sql`insert into inkomensberekening_draagkracht (aanvraag, berekening, persoon, vanaf, vaststelling, verbruikt)
    values (${tweede}, 1, ${persoon}, ${VANAF}, 1, 10500)`.execute(trx);
  return { eerste, tweede, persoon };
}
const stand = async (trx: Transaction<Schema>, persoon: string) => {
  const vaststellingen = await trx
    .selectFrom('draagkrachtvaststelling')
    .select(['volgnummer', 'bedrag', 'aanvraag', 'reden', 'actor'])
    .where('persoon', '=', persoon)
    .orderBy('volgnummer')
    .execute();
  const { rows } = await sql<{ door: number }>`
    select verbruikt_door_vernietigde as door from draagkrachtperiode where persoon = ${persoon}`.execute(trx);
  return { door: rows.map((r) => r.door), vaststellingen };
};

describe('migratie 0114: wat de vernietiger van een dossier bijzondere bijstand mag', () => {
  it('lezen alleen nummers, dagen, de soort van een besluit en wie akkoord gaf: geen naam, bedrag, rekeningnummer of tekst', async () => {
    const { rows } = await sql<{ kolom: string }>`
      select a.attname as kolom
      from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where c.relnamespace = 'public'::regnamespace
        and c.relname ~ '^(inkomen|betaal|betaling|gevonden|draagkracht|gesloten_inkomen|geldende_inkomen|bekend_betaal)'
        and has_column_privilege(${ROL}, c.oid, a.attnum, 'SELECT')
      group by a.attname order by a.attname collate "C"`.execute(db);
    expect(rows.map((r) => r.kolom)).toEqual([
      'aanvraag',
      'actor',
      'bericht',
      'bezwaar_tot',
      'einddatum',
      'gesloten_op',
      'id',
      'kenmerk',
      'koppelherkomst',
      'objectsleutel',
      'oordeel',
      'partner',
      'persoon',
      'soort',
      'team',
      'tijdstip',
      'volgnummer',
      'zaaknummer',
    ]);
  });

  it.each([
    ['een bedrag lezen', `select bedrag from inkomensbesluit`],
    ['een naam lezen', `select naam from betaalopdracht`],
    ['een rekeningnummer lezen', `select rekeningnummer from betaalrekening`],
    ['een gevonden rekeningnummer lezen', `select rekeningnummer from gevonden_betaling`],
    ['de reden van een uitzondering lezen', `select reden from inkomensvernietigingsoordeel`],
    ['de reden van een andere dag van verzending lezen', `select reden from inkomensbekendmaking_verbetering`],
    ['een oordeel verwijderen', `delete from inkomensvernietigingsoordeel`],
    ['zelf akkoord geven', `insert into inkomensvernietigingsoordeel (aanvraag) values ('x')`],
    ['draagkracht lezen', `select bedrag from draagkrachtvaststelling`],
    ['draagkracht verwijderen', `delete from draagkrachtverbruik where aanvraag = 'x'`],
    ['een aanvraag wijzigen', `update inkomensaanvraag set team = 'x'`],
    ['de betaalstop opheffen', `delete from betaalstop`],
    ['een tabel legen', `truncate inkomensaanvraag cascade`],
  ])('weigert: %s', async (_wat, opdracht) => {
    await inTransactie(async (trx) => {
      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tekst uit deze test, geen invoer
      expect(await fout(trx, () => sql.raw(opdracht).execute(trx))).toContain('permission denied');
    });
  });

  it('geen andere rol verwijdert iets van een dossier, of haalt het dossier van de draagkracht af', async () => {
    const { rows } = await sql<{ rol: string }>`
      select distinct r.rolname as rol from pg_roles r, pg_class c
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper and c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
        and not pg_has_role(r.oid, c.relowner, 'member')
        and (c.relname ~ '^(inkomen|betaal|betaling|gevonden|draagkracht)' and has_table_privilege(r.oid, c.oid, 'DELETE')
          or has_function_privilege(r.oid, 'draagkracht_zonder_dossier(text)', 'EXECUTE'))`.execute(db);
    expect(rows).toEqual([{ rol: ROL }]);
  });
});

describe('migratie 0114: de verklaring', () => {
  it('noemt het domein en één termijn; weken zijn er alleen bij Inkomen, en wat er al stond is van de Wmo', async () => {
    await inTransactie(async (trx) => {
      const weken = { bewaartermijn_jaren: null, bewaartermijn_weken: 6 };
      expect(await fout(trx, () => verklaar(trx))).toBe('');
      expect(await fout(trx, () => verklaar(trx, weken))).toBe('');
      expect(await fout(trx, () => verklaar(trx, { domein: 'wmo' }))).toBe('');
      expect(await fout(trx, () => verklaar(trx, { domein: 'jeugd' }))).toContain('domein_geldig');
      for (const anders of [
        { ...weken, domein: 'wmo' },
        { bewaartermijn_weken: 6 },
        { bewaartermijn_jaren: null },
        { bewaartermijn_jaren: 0 },
        { ...weken, bewaartermijn_weken: 0 },
      ])
        expect(await fout(trx, () => verklaar(trx, anders)), JSON.stringify(anders)).toContain('termijn_geldig');
      await sql`insert into vernietigingsverklaring (zaak, categorie, omschrijving, bewaartermijn_jaren, grondslag, laatste_wijziging, vroegste_dag,
          aanleiding, akkoord_door, akkoord_op, vernietigd_op, systeem, versie, wijze, aantal_documenten)
        values (${VERKLARING.zaak}, '4.1', 'Synthetisch', 15, 'Synthetisch', '2027-06-10', '2042-06-10', 'termijn verstreken', 'u-tara',
          '2042-06-11T09:00:00Z', '2042-06-12T09:00:00Z', 'proef', 'proef', 'Synthetisch', 0)`.execute(trx);
      expect(
        await trx.selectFrom('vernietigingsverklaring').select('domein').where('zaak', '=', VERKLARING.zaak).execute(),
      ).toEqual([{ domein: 'wmo' }]);
    });
  });
});

describe('migratie 0114: draagkracht zonder dossier (P4)', () => {
  it('zonder verklaring van dit domein gebeurt er niets', async () => {
    await inTransactie(async (trx) => {
      const { eerste } = await deelDraagkracht(trx);
      expect(await fout(trx, () => zonderDossier(trx, eerste))).toContain('zonder verklaring');
      await verklaar(trx, { zaak: eerste, domein: 'wmo' });
      expect(await fout(trx, () => zonderDossier(trx, eerste))).toContain('zonder verklaring');
    });
  });

  it('zolang een ander dossier haar gebruikt, blijven de bedragen; daarna gaat de periode weg', async () => {
    await inTransactie(async (trx) => {
      const { eerste, tweede, persoon } = await deelDraagkracht(trx);
      const vanTweede = { volgnummer: 2, bedrag: 30_000, aanvraag: tweede, reden: 'Synthetisch', actor: 'u-ines' };
      await verklaar(trx, { zaak: eerste });
      await zonderDossier(trx, eerste);
      expect(await stand(trx, persoon)).toEqual({
        door: [10_500],
        vaststellingen: [{ volgnummer: 1, bedrag: 37_404, aanvraag: null, reden: null, actor: null }, vanTweede],
      });

      // Wat het vernietigde dossier verbruikte, telt nog mee: van € 300,00 is € 145,00 over.
      const meer = (bedrag: number) =>
        trx
          .insertInto('draagkrachtverbruik')
          .values({ persoon, vanaf: VANAF, aanvraag: eerste, besluit: 1, nummer: 0, bedrag, herkomst: null })
          .execute();
      expect(await fout(trx, () => meer(14_501))).toContain('minder draagkracht over');
      expect(await fout(trx, () => meer(14_500))).toBe('');

      await verklaar(trx, { zaak: tweede });
      await zonderDossier(trx, tweede);
      expect(await stand(trx, persoon)).toEqual({ door: [], vaststellingen: [] });
    });
  });

  it('een vaststelling noemt haar hele dossier of niets', async () => {
    await inTransactie(async (trx) => {
      const { eerste } = await deelDraagkracht(trx);
      const wis = (actor: string | null, reden: string | null, aanvraag: string | null = null) =>
        fout(trx, () =>
          sql`update draagkrachtvaststelling set aanvraag = ${aanvraag}, actor = ${actor}, reden = ${reden},
              berekening = case when ${aanvraag}::text is null then null else berekening end,
              tijdstip = case when ${aanvraag}::text is null then null else tijdstip end
            where aanvraag = ${eerste}`.execute(trx),
        );
      expect(await wis(null, null, eerste)).toContain('dossier_geldig');
      expect(await wis('u-ines', null)).toContain('dossier_geldig');
      expect(await wis(null, 'Synthetisch')).toContain('reden_geldig');
      expect(await wis(null, null)).toBe('');
    });
  });
});

describe('migratie 0114: herhaalbaar (LES-0014)', () => {
  it('up mag twee keer; down weigert na een vernietigd dossier, en mag anders twee keer', async () => {
    await inTransactie(async (trx) => {
      await maakInkomenLeeg(trx);
      await m0138.down(trx);
      await m0116.down(trx);
      await m0115.down(trx);
      await sql`alter table vernietigingsverklaring disable trigger user`.execute(trx);
      await sql`delete from te_vernietigen_object o using vernietigingsverklaring v where v.zaak = o.zaak and v.domein = 'inkomen'`.execute(
        trx,
      );
      await trx.deleteFrom('vernietigingsverklaring').where('domein', '=', 'inkomen').execute();
      await m0114.up(trx);
      const weigert = 'er is een dossier bijzondere bijstand vernietigd';
      expect(
        await fout(trx, async () => {
          await verklaar(trx);
          await m0114.down(trx);
        }),
      ).toContain(weigert);

      const rechten = async () =>
        (
          await sql<{ aantal: string }>`
            select count(*) as aantal from pg_class c
            where c.relname ~ '^(inkomen|betaal)' and c.relkind = 'r' and has_table_privilege(${ROL}, c.oid, 'DELETE')`.execute(
            trx,
          )
        ).rows[0]?.aantal;
      const voor = await rechten();
      await m0114.down(trx);
      await m0114.down(trx);
      expect(await rechten()).toBe('0');
      const { rows } = await sql<{ over: number }>`
        select count(*)::int as over from information_schema.columns
        where table_schema = 'public' and (table_name, column_name) in (('vernietigingsverklaring', 'domein'),
          ('vernietigingsverklaring', 'bewaartermijn_weken'), ('draagkrachtperiode', 'verbruikt_door_vernietigde'))`.execute(
        trx,
      );
      expect(rows).toEqual([{ over: 0 }]);
      await m0114.up(trx);
      expect(await rechten()).toBe(voor);
      expect(await fout(trx, () => deelDraagkracht(trx))).toBe('');
    });
  });
});
