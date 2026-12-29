import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Kalenderdatum, kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0119 (R-075 van wmo-melding; ADR-0052, tweede aanvulling 2026-12-28): producten met een ingangsdag, in tabellen die alleen groeien, en wat het
// beheer aan het aanbod mag. Als beheerrol in een transactie die altijd teruggaat (LES-0011). Alles synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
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

async function fout(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await stap().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

/** Een dag vanaf vandaag in Nederlandse tijd, volgens de klok van de database. */
async function dag(trx: Transaction<Schema>, erbij: number): Promise<Kalenderdatum> {
  const { rows } = await sql<{ dag: string }>`
    select ((now() at time zone 'Europe/Amsterdam')::date + ${erbij}::int)::text as dag`.execute(trx);
  return kalenderdatum(rows[0]?.dag ?? '');
}

const alsBeheer = async (trx: Transaction<Schema>) => {
  await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0119', true),
    set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};

const AANBIEDER = 'aanbieder-m0119';
const VOORZIENING = 'voorziening-m0119';

/** Een eigen aanbieder en voorziening, los van wat andere tests gebruiken. */
async function zetNeer(trx: Transaction<Schema>): Promise<void> {
  await trx
    .insertInto('aanbieder')
    .values({ id: AANBIEDER, naam: 'Proefaanbieder (synthetisch)', agb_code: '00000119' })
    .execute();
  await trx.insertInto('voorziening').values({ id: VOORZIENING, naam: 'Proefvoorziening 0119' }).execute();
}

interface Rij {
  geldt_van?: string | null;
  code?: string;
  laatste_dag?: string | null;
  ingetrokken?: boolean;
}
const wmo = (trx: Transaction<Schema>, rij: Rij) =>
  trx
    .insertInto('voorziening_product')
    .values({ voorziening: VOORZIENING, aanbieder: AANBIEDER, categorie: '02', code: 'PR01', ...rij })
    .execute();
const jeugd = (trx: Transaction<Schema>, rij: Rij) =>
  trx
    .insertInto('jeugdproduct')
    .values({ voorziening: 'jeugdhulp-ambulant', aanbieder: AANBIEDER, categorie: '45', code: 'PJ01', ...rij })
    .execute();
const PRODUCTEN = [
  ['voorziening_product', wmo],
  ['jeugdproduct', jeugd],
] as const;

describe('migratie 0119: het aanbod met een ingangsdag', () => {
  it('neemt over wat er stond, vanaf het begin; up en down mogen twee keer', async () => {
    await inTransactie(async (trx) => {
      await m0119.down(trx);
      await m0119.down(trx);
      await zetNeer(trx);
      await sql`insert into voorziening_product (voorziening, aanbieder, categorie, code, laatste_dag)
        values (${VOORZIENING}, ${AANBIEDER}, '02', 'OUD', '2020-01-31')`.execute(trx);
      await m0119.up(trx);
      await m0119.up(trx);
      const { rows } = await sql`select code, geldt_van, laatste_dag::text, ingetrokken from voorziening_product
        where voorziening = ${VOORZIENING}`.execute(trx);
      expect(rows).toEqual([{ code: 'OUD', geldt_van: null, laatste_dag: '2020-01-31', ingetrokken: false }]);
    });
  });

  it.each(PRODUCTEN)(
    '%s: terug houdt over wat er vandaag geldt; staat er iets gepland, dan weigert terug',
    async (tabel, voegToe) => {
      await inTransactie(async (trx) => {
        await zetNeer(trx);
        const [vandaag, morgen] = [await dag(trx, 0), await dag(trx, 1)];
        await voegToe(trx, { code: 'AA1' });
        await voegToe(trx, { geldt_van: vandaag, code: 'AA2' });
        await voegToe(trx, { geldt_van: vandaag, code: 'AA3' });
        await voegToe(trx, { geldt_van: morgen, code: 'AA4' });
        expect(await fout(trx, () => m0119.down(trx))).toContain('er staat een wijziging van een product gepland');
        await voegToe(trx, { geldt_van: morgen, code: 'AA4', ingetrokken: true });
        await m0119.down(trx);
        // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste tabelnaam uit deze test, geen invoer
        const { rows } = await sql`select code from ${sql.table(tabel)} where aanbieder = ${AANBIEDER}`.execute(trx);
        expect(rows).toEqual([{ code: 'AA3' }]);
      });
    },
  );

  it.each(PRODUCTEN)('%s: groeit alleen, ook voor de beheerrol, en weigert wat niet kan', async (tabel, voegToe) => {
    await inTransactie(async (trx) => {
      await zetNeer(trx);
      const [gisteren, vandaag, morgen] = [await dag(trx, -1), await dag(trx, 0), await dag(trx, 1)];
      await voegToe(trx, {});
      const waar = sql`where aanbieder = ${AANBIEDER}`;
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste tabelnaam uit deze test, geen invoer
      const naam = sql.table(tabel);
      for (const opdracht of [sql`update ${naam} set code = 'X' ${waar}`, sql`delete from ${naam} ${waar}`]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('een product verandert nooit');
      }
      const poging = (rij: Rij) => fout(trx, () => voegToe(trx, rij));
      expect(await poging({ geldt_van: gisteren })).toContain('niet_met_terugwerkende_kracht');
      expect(await poging({ geldt_van: vandaag })).toBe('');
      expect(await poging({ geldt_van: morgen, laatste_dag: vandaag })).toContain('laatste_dag_na_ingang');
      expect(await poging({ geldt_van: morgen, laatste_dag: morgen })).toBe('');
      expect(await poging({ geldt_van: vandaag, ingetrokken: true })).toContain('intrekken_vooraf');
      expect(await poging({ ingetrokken: true })).toContain('intrekken_vooraf');
      expect(await poging({ geldt_van: morgen, ingetrokken: true })).toBe('');
    });
  });

  it('het beheer voegt toe met een ingangsdag, wijzigt een naam en een laatste dag, en nooit iets in het verleden', async () => {
    await inTransactie(async (trx) => {
      await alsBeheer(trx);
      await zetNeer(trx);
      const [gisteren, vandaag] = [await dag(trx, -1), await dag(trx, 0)];
      for (const [, voegToe] of PRODUCTEN) {
        expect(await fout(trx, () => voegToe(trx, {}))).toContain('heeft een ingangsdag');
        expect(await fout(trx, () => voegToe(trx, { geldt_van: vandaag, laatste_dag: gisteren }))).not.toBe('');
        expect(await fout(trx, () => voegToe(trx, { geldt_van: vandaag, laatste_dag: vandaag }))).toBe('');
      }
      const aanbieder = (set: { naam?: string; laatste_dag?: string | null }) => () =>
        trx.updateTable('aanbieder').set(set).where('id', '=', AANBIEDER).execute();
      expect(await fout(trx, aanbieder({ laatste_dag: gisteren }))).toContain(
        'een laatste dag ligt niet in het verleden',
      );
      await aanbieder({ laatste_dag: vandaag })();
      await aanbieder({ laatste_dag: null, naam: 'Anders (synthetisch)' })();
      await trx.updateTable('voorziening').set({ naam: 'Anders 0119' }).where('id', '=', VOORZIENING).execute();

      // Een aanbieder die al eerder stopte, kan nog een andere naam krijgen: zijn laatste dag verandert dan niet.
      await sql`reset role`.execute(trx);
      await aanbieder({ laatste_dag: '2020-01-31' })();
      await alsBeheer(trx);
      expect(await fout(trx, aanbieder({ naam: 'Nog anders (synthetisch)' }))).toBe('');

      const magNiet = [
        sql`update aanbieder set agb_code = '00000120'`,
        sql`delete from aanbieder where id = ${AANBIEDER}`,
        sql`delete from voorziening where id = ${VOORZIENING}`,
        sql`delete from voorziening_product where voorziening = ${VOORZIENING}`,
        sql`update jeugdproduct set code = 'X'`,
        sql`insert into voorziening_product (voorziening, aanbieder, categorie, code, geldt_van, vastgelegd_op)
          values (${VOORZIENING}, ${AANBIEDER}, '02', 'X', '2020-01-01', '2020-01-01')`,
        sql`select 1 from inrichting_geschiedenis`,
        sql`select 1 from conceptbeschikking`,
      ];
      for (const opdracht of magNiet)
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('permission denied');
    });
  });

  it('alleen het beheer leest de drie views en schrijft het aanbod', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['aanbod_wijziging', 'aangeboden_product', 'aanvraag_per_voorziening']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'teambeheer aanbod_wijziging SELECT',
      'teambeheer aangeboden_product SELECT',
      'teambeheer aanvraag_per_voorziening SELECT',
    ]);
    const kolommen = await sql<{ mag: string }>`
      select r || ' ' || lower(p) || ' ' || c.relname || ': ' || string_agg(attname, ' ' order by attnum) collate "C" as mag
      from unnest(${sql.val(ROLLEN)}::text[]) r, unnest(array['INSERT', 'UPDATE']) p, pg_attribute a join pg_class c on c.oid = a.attrelid
      where c.relnamespace = 'public'::regnamespace
        and c.relname in ('aanbieder', 'voorziening', 'voorziening_product', 'jeugdproduct') and attnum > 0
        and not attisdropped and has_column_privilege(r || '_vlietdorp', c.oid, attnum, p)
      group by r, p, c.relname order by 1`.execute(db);
    const product = (tabel: string) =>
      `teambeheer insert ${tabel}: voorziening aanbieder categorie code laatste_dag geldt_van ingetrokken`;
    expect(kolommen.rows.map((r) => r.mag)).toEqual([
      'teambeheer insert aanbieder: id naam agb_code',
      product('jeugdproduct'),
      'teambeheer insert voorziening: id naam',
      product('voorziening_product'),
      'teambeheer update aanbieder: naam laatste_dag',
      'teambeheer update voorziening: naam',
    ]);
  });

  it('elke wijziging staat met naam in de laatste wijzigingen en in de audit', async () => {
    await inTransactie(async (trx) => {
      await alsBeheer(trx);
      await zetNeer(trx);
      const morgen = await dag(trx, 1);
      await wmo(trx, { geldt_van: morgen });
      await trx.updateTable('aanbieder').set({ laatste_dag: morgen }).where('id', '=', AANBIEDER).execute();
      const wijzigingen = await trx
        .selectFrom('aanbod_wijziging')
        .select([
          'soort',
          'tabel',
          'voorziening',
          'aanbieder',
          'naam',
          'code',
          'geldt_van',
          'laatste_dag',
          'laatste_dag_oud',
        ])
        .where('actor', '=', 'beheerder-0119')
        .orderBy('id')
        .execute();
      const niets = { voorziening: null, aanbieder: null, naam: null, code: null, geldt_van: null, laatste_dag: null };
      expect(wijzigingen).toEqual([
        {
          ...niets,
          soort: 'toevoegen',
          tabel: 'aanbieder',
          aanbieder: AANBIEDER,
          naam: 'Proefaanbieder (synthetisch)',
          laatste_dag_oud: null,
        },
        {
          ...niets,
          soort: 'toevoegen',
          tabel: 'voorziening',
          voorziening: VOORZIENING,
          naam: 'Proefvoorziening 0119',
          laatste_dag_oud: null,
        },
        {
          ...niets,
          soort: 'toevoegen',
          tabel: 'voorziening_product',
          voorziening: VOORZIENING,
          aanbieder: AANBIEDER,
          code: 'PR01',
          geldt_van: morgen,
          laatste_dag_oud: null,
        },
        {
          ...niets,
          soort: 'wijzigen',
          tabel: 'aanbieder',
          aanbieder: AANBIEDER,
          naam: 'Proefaanbieder (synthetisch)',
          laatste_dag: morgen,
          laatste_dag_oud: null,
        },
      ]);
      await sql`reset role`.execute(trx);
      const { rows } = await sql`select actor, actortype, handeling, objecttype, doel from audit
        where actor = 'beheerder-0119' order by id`.execute(trx);
      const regel = { actor: 'beheerder-0119', actortype: 'medewerker', doel: 'inrichting beheren' };
      expect(rows).toEqual([
        { ...regel, handeling: 'toevoegen', objecttype: 'aanbieder' },
        { ...regel, handeling: 'toevoegen', objecttype: 'voorziening' },
        { ...regel, handeling: 'toevoegen', objecttype: 'voorziening_product' },
        { ...regel, handeling: 'wijzigen', objecttype: 'aanbieder' },
      ]);
    });
  });

  it('de aantallen: wat wacht op een antwoord per ingangsdatum, en aanvragen zonder besluit; zonder zaken', async () => {
    await inTransactie(async (trx) => {
      await zetNeer(trx);
      const aanvraag = async (nummer: number, ingangsdatum: string | null) => {
        const [id, melding] = [`A-M0119-${nummer}`, `M-M0119-${nummer}`];
        await sql`insert into melding (id, meldingsdatum, team) values (${melding}, '2027-01-11', 'standaard')`.execute(
          trx,
        );
        await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
          values (${id}, ${melding}, ${VOORZIENING}, '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
        if (ingangsdatum === null) return;
        await sql`insert into conceptbeschikking (aanvraag, volgnummer, ingangsdatum, opgeslagen_door, opgeslagen_op)
          values (${id}, 1, ${ingangsdatum}, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
        await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op, aanbieder, categorie, code)
          values (${id}, 1, 0, 'C-15', '2027-02-09T09:00:00Z', ${AANBIEDER}, '02', 'PR01')`.execute(trx);
      };
      await aanvraag(1, '2027-03-01');
      await aanvraag(2, null);
      const aantal = async () =>
        (
          await sql`select domein, aantal, zonder_besluit from aanvraag_per_voorziening where voorziening = ${VOORZIENING}`.execute(
            trx,
          )
        ).rows;
      const aangeboden = async () =>
        (
          await sql`select domein, aanbieder, code, ingangsdatum::text, aantal from aangeboden_product
            where voorziening = ${VOORZIENING} order by ingangsdatum`.execute(trx)
        ).rows;
      expect(await aantal()).toEqual([{ domein: 'wmo', aantal: 2, zonder_besluit: 2 }]);
      const wacht = { domein: 'wmo', aanbieder: AANBIEDER, code: 'PR01', ingangsdatum: '2027-03-01', aantal: 1 };
      expect(await aangeboden()).toEqual([wacht]);
      // Een nieuwere versie van het concept: de aanbieding telt niet meer mee.
      await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
        values ('A-M0119-1', 2, 'C-15', '2027-02-10T09:00:00Z')`.execute(trx);
      expect(await aangeboden()).toEqual([]);
    });
  });
});
