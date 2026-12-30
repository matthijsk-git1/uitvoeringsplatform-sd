import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Kalenderdatum, kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { leesOndertekening } from '../ondertekening/adapters/database/ondertekening-lezen.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0117 (R-074 en R-050; ADR-0052): de ondertekening per domein, met een ingangsdag. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011). Synthetische functies en mandaatbesluiten.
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

const voegToe = (
  trx: Transaction<Schema>,
  rij: { geldt_van?: string; functie?: string | null; mandaatbesluit?: string | null; ingetrokken?: boolean },
) =>
  trx
    .insertInto('ondertekening')
    .values({ domein: 'wmo', functie: null, mandaatbesluit: null, ...rij })
    .returning('id')
    .executeTakeFirstOrThrow();

const rijen = (trx: Transaction<Schema>) =>
  trx.selectFrom('ondertekening').select(['id', 'domein', 'functie', 'mandaatbesluit']).orderBy('id').execute();

const kolommen = async (trx: Transaction<Schema>) =>
  (
    await sql<{ kolom: string }>`
      select column_name as kolom from information_schema.columns
      where table_name = 'gemeente_instelling' and column_name ~ '(functie|mandaatbesluit)$' order by 1`.execute(trx)
  ).rows.map((r) => r.kolom);

const alsBeheer = async (trx: Transaction<Schema>) => {
  await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0117', true),
    set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};

describe('migratie 0117: de ondertekening met een ingangsdag', () => {
  it('neemt over wat er stond, met een beginstand; up en down mogen twee keer', async () => {
    await inTransactie(async (trx) => {
      // Migratie 0117 kent de tabellen van migratie 0121, 0122 en 0126 niet, ook niet in de geschiedenis. Die groeit alleen; deze test gaat altijd terug.
      await sql`set local session_replication_role = replica`.execute(trx);
      await sql`delete from inrichting_geschiedenis where tabel in ('signaalgrens', 'controle', 'wijkteam')`.execute(
        trx,
      );
      await sql`set local session_replication_role = origin`.execute(trx);
      await m0117.down(trx);
      await m0117.down(trx);
      expect(await kolommen(trx)).toEqual([
        'functie',
        'inkomen_functie',
        'inkomen_mandaatbesluit',
        'jeugd_functie',
        'jeugd_mandaatbesluit',
        'mandaatbesluit',
      ]);
      await sql`update gemeente_instelling set functie = 'proeffunctie Wmo', mandaatbesluit = null,
        jeugd_functie = 'proeffunctie Jeugd', jeugd_mandaatbesluit = 'proefmandaat Jeugd',
        inkomen_functie = null, inkomen_mandaatbesluit = null`.execute(trx);

      await m0117.up(trx);
      const na = await rijen(trx);
      expect(na.map(({ domein, functie, mandaatbesluit }) => ({ domein, functie, mandaatbesluit }))).toEqual([
        { domein: 'wmo', functie: 'proeffunctie Wmo', mandaatbesluit: null },
        { domein: 'jeugd', functie: 'proeffunctie Jeugd', mandaatbesluit: 'proefmandaat Jeugd' },
      ]);
      expect(await kolommen(trx)).toEqual([]);
      const geschiedenis = await trx
        .selectFrom('inrichting_geschiedenis')
        .select(['soort', 'object'])
        .where('tabel', '=', 'ondertekening')
        .where(
          'object',
          'in',
          na.map((r) => `${r.domein}/${r.id}`),
        )
        .orderBy('id')
        .execute();
      expect(geschiedenis).toEqual(na.map((r) => ({ soort: 'beginstand', object: `${r.domein}/${r.id}` })));

      await m0117.up(trx);
      expect(await rijen(trx)).toEqual(na);
    });
  });

  it('terug zet neer wat er vandaag geldt; staat er iets gepland, dan gaat dat niet verloren maar weigert terug', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, { functie: 'functie van vandaag' });
      const morgen = await dag(trx, 1);
      await voegToe(trx, { geldt_van: morgen, functie: 'functie van morgen' });
      expect(await fout(trx, () => m0117.down(trx))).toContain('er staat een ondertekening gepland');

      await voegToe(trx, { geldt_van: morgen, ingetrokken: true });
      await m0117.down(trx);
      const { rows } = await sql<{ functie: string; mandaatbesluit: string | null }>`
        select functie, mandaatbesluit from gemeente_instelling`.execute(trx);
      expect(rows).toEqual([{ functie: 'functie van vandaag', mandaatbesluit: null }]);
    });
  });

  it('terug telt een ingetrokken dag niet mee, ook niet als die dag voorbij is', async () => {
    await inTransactie(async (trx) => {
      const eerder = (vastgelegd: number, geldtVan: number, functie: string | null) =>
        sql`insert into ondertekening (domein, functie, geldt_van, vastgelegd_op, ingetrokken)
          select 'inkomen', ${functie}::text, (now() at time zone 'Europe/Amsterdam')::date - ${geldtVan}::int,
            now() - make_interval(days => ${vastgelegd}::int), ${functie === null}`.execute(trx);
      // Een andere test kan voor vandaag iets hebben vastgelegd (LES-0011). De tabel groeit alleen; deze test gaat altijd terug.
      await sql`set local session_replication_role = replica`.execute(trx);
      await sql`delete from ondertekening where domein = 'inkomen'`.execute(trx);
      await sql`set local session_replication_role = origin`.execute(trx);
      await eerder(20, 20, 'gold al');
      await eerder(10, 5, 'zou ingaan');
      await eerder(8, 5, null);
      expect((await leesOndertekening(trx, 'inkomen')).functie).toBe('gold al');
      await m0117.down(trx);
      const { rows } = await sql`select inkomen_functie as functie from gemeente_instelling`.execute(trx);
      expect(rows).toEqual([{ functie: 'gold al' }]);
    });
  });

  it('de ingangsdag ligt nooit in het verleden, en intrekken kan alleen vooraf en zonder waarden', async () => {
    await inTransactie(async (trx) => {
      const [gisteren, vandaag, morgen] = [await dag(trx, -1), await dag(trx, 0), await dag(trx, 1)];
      const poging = (rij: Parameters<typeof voegToe>[1]) => fout(trx, () => voegToe(trx, rij));
      expect(await poging({ geldt_van: gisteren, functie: 'x' })).toContain('niet_met_terugwerkende_kracht');
      expect(await poging({ geldt_van: vandaag, functie: 'x' })).toBe('');
      expect(await poging({ geldt_van: vandaag, ingetrokken: true })).toContain('intrekken_vooraf');
      expect(await poging({ geldt_van: morgen, functie: 'x', ingetrokken: true })).toContain('intrekken_vooraf');
      expect(await poging({ geldt_van: morgen, ingetrokken: true })).toBe('');
      expect(await poging({ functie: ' ' })).toContain('functie_gevuld');
      expect(await poging({ mandaatbesluit: '' })).toContain('mandaatbesluit_gevuld');
      expect(
        await fout(trx, () => sql`insert into ondertekening (domein) values ('burgerzaken')`.execute(trx)),
      ).toContain('domein_geldig');
    });
  });

  it('groeit alleen, ook voor de beheerrol, en geeft bij elke rij de beheerder in de geschiedenis en de audit', async () => {
    await inTransactie(async (trx) => {
      const { id } = await voegToe(trx, { functie: 'eerste' });
      expect(
        await fout(trx, () => sql`update ondertekening set functie = 'tweede' where id = ${id}`.execute(trx)),
      ).toContain('een ondertekening verandert nooit');
      expect(await fout(trx, () => sql`delete from ondertekening where id = ${id}`.execute(trx))).toContain(
        'een ondertekening verandert nooit',
      );
      expect(await fout(trx, () => sql`truncate ondertekening`.execute(trx))).not.toBe('');

      await alsBeheer(trx);
      const rij = await voegToe(trx, { functie: 'van de beheerder' });
      const wijziging = await trx
        .selectFrom('ondertekening_wijziging')
        .select(['functie', 'actor', 'actortype'])
        .where('id', '=', rij.id)
        .execute();
      expect(wijziging).toEqual([{ functie: 'van de beheerder', actor: 'beheerder-0117', actortype: 'medewerker' }]);
      await sql`reset role`.execute(trx);
      expect(
        await trx
          .selectFrom('audit')
          .select(['actor', 'handeling', 'doel'])
          .where('objecttype', '=', 'ondertekening')
          .where('object_id', '=', `wmo/${rij.id}`)
          .execute(),
      ).toEqual([{ actor: 'beheerder-0117', handeling: 'toevoegen', doel: 'inrichting beheren' }]);
    });
  });

  it('de toepassing en Inkomen lezen; alleen het beheer voegt toe, en kiest nummer en tijdstip niet zelf', async () => {
    await inTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
          unnest(array['ondertekening', 'ondertekening_wijziging', 'aangeboden_ondertekening']) t,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(trx);
      expect(rows.map((r) => r.recht)).toEqual([
        'app ondertekening SELECT',
        'inkomen ondertekening SELECT',
        'teambeheer aangeboden_ondertekening SELECT',
        'teambeheer ondertekening SELECT',
        'teambeheer ondertekening_wijziging SELECT',
      ]);
      const mag = await sql<{ kolom: string }>`
        select attname as kolom from pg_attribute where attrelid = 'ondertekening'::regclass and attnum > 0
          and has_column_privilege('teambeheer_vlietdorp', attrelid, attnum, 'INSERT') order by attnum`.execute(trx);
      expect(mag.rows.map((r) => r.kolom)).toEqual(['domein', 'geldt_van', 'functie', 'mandaatbesluit', 'ingetrokken']);

      await alsBeheer(trx);
      expect(
        await fout(trx, () =>
          sql`insert into ondertekening (domein, vastgelegd_op) values ('wmo', '2020-01-01')`.execute(trx),
        ),
      ).toContain('permission denied');
      expect(await fout(trx, () => sql`select 1 from inrichting_geschiedenis`.execute(trx))).toContain(
        'permission denied',
      );
    });
  });

  it('per dag telt de laatste vastlegging, en een ingetrokken dag valt terug op wat er ervoor gold', async () => {
    await inTransactie(async (trx) => {
      const [vandaag, morgen] = [await dag(trx, 0), await dag(trx, 1)];
      await voegToe(trx, { functie: 'eerste van vandaag' });
      await voegToe(trx, { functie: 'tweede van vandaag' });
      await voegToe(trx, { geldt_van: morgen, functie: 'morgen' });
      expect((await leesOndertekening(trx, 'wmo', vandaag)).functie).toBe('tweede van vandaag');
      expect((await leesOndertekening(trx, 'wmo', morgen)).functie).toBe('morgen');
      await voegToe(trx, { geldt_van: morgen, ingetrokken: true });
      expect((await leesOndertekening(trx, 'wmo', morgen)).functie).toBe('tweede van vandaag');
    });
  });
});
