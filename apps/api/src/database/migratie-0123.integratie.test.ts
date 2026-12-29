import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { plusDagen } from '../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../klok.js';
import { beleidsvoorstellenTerug } from '../testhulp/beleid.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0123 from './migraties/0123-voorstel.js';
import type { Schema } from './schema.js';

// Migratie 0123 (R-079; ADR-0052, aanvulling 2026-12-29, deel 4): voorstellen en goedkeuren. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011). Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const VANDAAG = vandaagInNederland();
const over = (dagen: number) => plusDagen(VANDAAG, dagen);
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met alleen `toets` en `andere-vaststeller` aan, zonder wat andere tests vastlegden. */
const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await sql`alter table controle disable trigger user`.execute(trx);
      await sql`delete from controle`.execute(trx);
      await sql`alter table controle enable trigger user`.execute(trx);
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

/** Als `teambeheer_vlietdorp`, met deze actor en dit doel; `reset role` maakt het weer de beheerrol. */
const als = async (trx: Transaction<Schema>, actor: string, doel = 'inrichting beheren') => {
  await sql`reset role`.execute(trx);
  await sql`select set_config('uitvoeringsplatform.actor', ${actor}, true),
    set_config('uitvoeringsplatform.doel', ${doel}, true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};
const alsBram = (trx: Transaction<Schema>) => als(trx, 'bram-0123');
const alsGijs = (trx: Transaction<Schema>) => als(trx, 'gijs-0123', 'inrichting goedkeuren');
const alsBeheerrol = async (trx: Transaction<Schema>) => {
  await sql`reset role`.execute(trx);
  await sql`select set_config('uitvoeringsplatform.actor', '', true), set_config('uitvoeringsplatform.doel', '', true)`.execute(
    trx,
  );
};

const laatste = async (trx: Transaction<Schema>, controle: string) => {
  const rij = await trx
    .selectFrom('controle')
    .select((eb) => eb.fn.max('id').as('id'))
    .where('controle', '=', controle)
    .executeTakeFirst();
  return rij?.id ?? '0';
};
const stelVoor = async (
  trx: Transaction<Schema>,
  geldt_van: string,
  { controle = 'toets', soort = 'uitzetten', waarom = 'Synthetisch' } = {},
) => {
  const versie = await laatste(trx, controle);
  const { id } = await trx
    .insertInto('voorstel')
    .values({ controle, soort, geldt_van, waarom, versie })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
};
const handelAf = (trx: Transaction<Schema>, voorstel: string, uitkomst = 'goedgekeurd', reden: string | null = null) =>
  trx.insertInto('voorstel_afhandeling').values({ voorstel, uitkomst, reden }).execute();
const zet = (trx: Transaction<Schema>, aan: boolean | null, geldt_van: string, voorstel?: string, controle = 'toets') =>
  trx
    .insertInto('controle')
    .values({ controle, aan, geldt_van, ...(voorstel !== undefined && { voorstel }) })
    .execute();

describe('migratie 0123: voorstellen en goedkeuren', () => {
  it('terug en op mogen twee keer; na terug weigert de database elke "uit" van de gemeente weer', async () => {
    await inTransactie(async (trx) => {
      await beleidsvoorstellenTerug(trx);
      await m0123.down(trx);
      await m0123.down(trx);
      await alsBram(trx);
      expect(await fout(trx, () => zet(trx, false, VANDAAG))).toContain('vraagt een tweede persoon');
      await trx.selectFrom('controle_wijziging').select('id').execute();
      await alsBeheerrol(trx);
      await m0123.up(trx);
      await m0123.up(trx);
      await alsBram(trx);
      expect(await stelVoor(trx, over(3))).not.toBe('');
    });
  });

  it('met een goedgekeurd voorstel van precies die inhoud gaat de controle uit, één keer', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const v = await stelVoor(trx, over(3));
      expect(await fout(trx, () => zet(trx, false, over(3)))).toContain('vraagt een tweede persoon');
      expect(await fout(trx, () => zet(trx, false, over(3), v))).toContain('niet goedgekeurd');
      await alsGijs(trx);
      await handelAf(trx, v);
      expect(await fout(trx, () => zet(trx, false, over(4), v))).toContain('iets anders');
      expect(await fout(trx, () => zet(trx, null, over(3), v))).toContain('iets anders');
      expect(await fout(trx, () => zet(trx, false, over(3), v, 'andere-vaststeller'))).toContain('iets anders');
      await zet(trx, false, over(3), v);
      expect(await fout(trx, () => zet(trx, false, over(3), v))).toContain('iets anders');
      const [rij] = await trx.selectFrom('controle_wijziging').selectAll().orderBy('id', 'desc').limit(1).execute();
      expect(rij).toMatchObject({ aan: false, geldt_van: over(3), actor: 'gijs-0123', voorstel: v });
    });
  });

  it('een geplande "aan" intrekken vraagt een voorstel, een geplande "uit" niet', async () => {
    await inTransactie(async (trx) => {
      await zet(trx, false, VANDAAG);
      await zet(trx, true, over(3));
      await zet(trx, false, over(6));
      await alsBram(trx);
      expect(await fout(trx, () => zet(trx, null, over(3)))).toContain('vraagt een tweede persoon');
      expect(await fout(trx, () => zet(trx, null, over(4)))).toContain('vraagt een tweede persoon');
      await zet(trx, null, over(6));
      const v = await stelVoor(trx, over(3), { soort: 'intrekken' });
      await alsGijs(trx);
      await handelAf(trx, v);
      await zet(trx, null, over(3), v);
    });
  });

  it('wie het voorstel deed, keurt niet goed en wijst niet af, maar trekt het wel in; en alles hoogstens één keer', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const v = await stelVoor(trx, over(3));
      await als(trx, 'bram-0123', 'inrichting goedkeuren');
      expect(await fout(trx, () => handelAf(trx, v))).toContain('beoordeelt het niet');
      expect(await fout(trx, () => handelAf(trx, v, 'afgewezen', 'Synthetisch'))).toContain('beoordeelt het niet');
      await alsBram(trx);
      await handelAf(trx, v, 'ingetrokken');
      await alsGijs(trx);
      expect(await fout(trx, () => handelAf(trx, v))).toContain('voorstel_afhandeling_pkey');
      expect(await fout(trx, () => zet(trx, false, over(3), v))).toContain('niet goedgekeurd');
    });
  });

  it('is de controle intussen gewijzigd, dan gaat goedkeuren niet door', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const v = await stelVoor(trx, over(3));
      await alsBeheerrol(trx);
      await zet(trx, false, VANDAAG);
      await alsGijs(trx);
      expect(await fout(trx, () => handelAf(trx, v))).toContain('niet meer klopt');
      await handelAf(trx, v, 'afgewezen', 'Synthetisch');
    });
  });

  it('een bekende controle en soort, een reden, en geen dag die voorbij is', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const poging = (dag: string, rest: Parameters<typeof stelVoor>[2] = {}) =>
        fout(trx, () => stelVoor(trx, dag, rest));
      expect(await poging(VANDAAG, { controle: 'vier ogen' })).toContain('controle_geldig');
      expect(await poging(VANDAAG, { soort: 'aanzetten' })).toContain('soort_geldig');
      expect(await poging(VANDAAG, { waarom: '  ' })).toContain('waarom_geldig');
      expect(await poging(over(-1))).toContain('terugwerkende_kracht');
      expect(await poging(VANDAAG, { soort: 'intrekken' })).toContain('intrekken_vooraf');
      const v = await stelVoor(trx, VANDAAG);
      await alsGijs(trx);
      for (const [uitkomst, reden] of [
        ['afgewezen', null],
        ['afgewezen', ' '],
        ['goedgekeurd', 'Synthetisch'],
      ] as const) {
        expect(await fout(trx, () => handelAf(trx, v, uitkomst, reden))).toContain('reden_geldig');
      }
      expect(await fout(trx, () => handelAf(trx, v, 'verlopen'))).toContain('uitkomst_geldig');
    });
  });

  it('elke stap staat in de audit, met wie het deed en het doel; de reden niet', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const eerste = await stelVoor(trx, over(3));
      const tweede = await stelVoor(trx, over(3), { controle: 'andere-vaststeller' });
      const derde = await stelVoor(trx, over(3), { controle: 'alleen-voor-jezelf' });
      await handelAf(trx, derde, 'ingetrokken');
      await alsGijs(trx);
      await handelAf(trx, eerste);
      await zet(trx, false, over(3), eerste);
      await handelAf(trx, tweede, 'afgewezen', 'Synthetisch');
      await alsBeheerrol(trx);
      const regels = await trx
        .selectFrom('audit')
        .select(['actor', 'handeling', 'objecttype', 'object_id', 'doel', 'actortype'])
        .where('actor', 'in', ['bram-0123', 'gijs-0123'])
        .orderBy('id')
        .execute();
      expect(regels.map((r) => [r.actor, r.handeling, r.objecttype, r.doel])).toEqual([
        ['bram-0123', 'voorstellen', 'voorstel', 'inrichting beheren'],
        ['bram-0123', 'voorstellen', 'voorstel', 'inrichting beheren'],
        ['bram-0123', 'voorstellen', 'voorstel', 'inrichting beheren'],
        ['bram-0123', 'voorstel intrekken', 'voorstel', 'inrichting beheren'],
        ['gijs-0123', 'goedkeuren', 'voorstel', 'inrichting goedkeuren'],
        ['gijs-0123', 'toevoegen', 'controle', 'inrichting goedkeuren'],
        ['gijs-0123', 'afwijzen', 'voorstel', 'inrichting goedkeuren'],
      ]);
      expect(regels.map((r) => r.object_id).filter((id) => !id.includes('/'))).toEqual([
        eerste,
        tweede,
        derde,
        derde,
        eerste,
        tweede,
      ]);
      expect(new Set(regels.map((r) => r.actortype))).toEqual(new Set(['medewerker']));
    });
  });

  it('met het doel van wie goedkeurt verandert er verder niets aan de inrichting', async () => {
    await inTransactie(async (trx) => {
      await zet(trx, false, VANDAAG);
      await alsGijs(trx);
      expect(await fout(trx, () => zet(trx, true, over(3)))).toContain('ander doel');
      expect(
        await fout(trx, () => trx.insertInto('signaalgrens').values({ termijn: 'wmo-onderzoek', dagen: 9 }).execute()),
      ).not.toBe('');
    });
  });

  it('een voorstel en een afhandeling veranderen nooit en gaan nooit weg, ook niet door de beheerrol', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const v = await stelVoor(trx, over(3));
      await alsGijs(trx);
      await handelAf(trx, v);
      await alsBeheerrol(trx);
      for (const opdracht of [
        sql`update voorstel set waarom = 'anders'`,
        sql`delete from voorstel`,
        sql`update voorstel_afhandeling set uitkomst = 'afgewezen'`,
        sql`delete from voorstel_afhandeling`,
        sql`truncate voorstel_afhandeling`,
      ]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('een voorstel verandert nooit');
      }
    });
  });

  it('de beheerrol zet een controle uit zonder voorstel', async () => {
    await inTransactie(async (trx) => {
      await zet(trx, false, VANDAAG);
      const [rij] = await trx.selectFrom('controle_wijziging').selectAll().orderBy('id', 'desc').limit(1).execute();
      expect(rij).toMatchObject({ aan: false, actortype: 'beheer', voorstel: null });
    });
  });

  it('alleen het beheer leest en voegt toe, en kiest niet wie het deed of wanneer', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['voorstel', 'voorstel_afhandeling']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(['teambeheer voorstel SELECT', 'teambeheer voorstel_afhandeling SELECT']);
    const kolommen = await sql<{ recht: string }>`
      select r || ' ' || c.table_name || '.' || c.column_name collate "C" as recht
      from unnest(${sql.val(ROLLEN)}::text[]) r, information_schema.columns c
      where c.table_schema = 'public' and c.table_name in ('voorstel', 'voorstel_afhandeling')
        and has_column_privilege(r || '_vlietdorp', c.table_name, c.column_name, 'INSERT') order by 1`.execute(db);
    expect(kolommen.rows.map((r) => r.recht)).toEqual([
      // Sinds migratie 0124 ook het beleid.
      'teambeheer voorstel.aanvraagtermijn',
      'teambeheer voorstel.bron',
      'teambeheer voorstel.controle',
      'teambeheer voorstel.draagkrachtpercentage',
      'teambeheer voorstel.draagkrachtperiode',
      'teambeheer voorstel.drempelbedrag_toepassen',
      'teambeheer voorstel.eigen_drempelbedrag',
      'teambeheer voorstel.geldt_tot_en_met',
      'teambeheer voorstel.geldt_van',
      'teambeheer voorstel.soort',
      'teambeheer voorstel.versie',
      'teambeheer voorstel.vrijgesteld_percentage',
      'teambeheer voorstel.waarom',
      'teambeheer voorstel_afhandeling.reden',
      'teambeheer voorstel_afhandeling.uitkomst',
      'teambeheer voorstel_afhandeling.voorstel',
    ]);
  });
});
