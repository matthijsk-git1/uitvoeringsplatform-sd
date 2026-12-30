import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0027 from './migraties/0027-rol-teambeheer.js';
import type { Schema } from './schema.js';

// Migratie 0027 (R-023; ADR-0035, de databaserol; ADR-0012, aanvulling 2026-12-07): de rol teambeheer_<gemeente> voor
// de beheerroutes. Wat de rol mag, en dat een wijziging met die rol via de trigger van 0026 een spoor nalaat met de
// beheerder als actor. Als beheerrol in één transactie die altijd teruggaat, met `set local role` voor de rol
// (LES-0011). Synthetische ID's en namen.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;
const ROL = 'teambeheer_vlietdorp';

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
});

afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** Probeert een stap en zet de transactie daarna terug naar vóór die stap; geeft de fout, of undefined. */
async function probeer(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<unknown> {
  await sql`savepoint probeer`.execute(trx);
  const fout = await stap().then(
    () => undefined,
    (f: unknown) => f,
  );
  await sql`rollback to savepoint probeer`.execute(trx);
  return fout;
}

/** Per tabel welke rechten de rol heeft, als `S`, `I`, `U`, `D` en `T`. */
async function rechten(trx: Transaction<Schema>, tabellen: readonly string[]): Promise<Record<string, string>> {
  const { rows } = await sql<{ tabel: string; rechten: string }>`
    select t as tabel, string_agg(left(p, 1), '' order by o) filter (where has_table_privilege(${ROL}, t, p)) as rechten
    from unnest(${tabellen}::text[]) t,
      unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)
    group by t`.execute(trx);
  return Object.fromEntries(rows.map((r) => [r.tabel, r.rechten ?? '']));
}

const alsBeheerder = (trx: Transaction<Schema>, actor: string) =>
  sql`select set_config('uitvoeringsplatform.actor', ${actor}, true),
    set_config('uitvoeringsplatform.doel', 'toegang inrichten', true)`.execute(trx);

describe('migratie 0027: de rol teambeheer_<gemeente>', () => {
  it('leest en wijzigt team, teamlid en medewerker; van audit alleen toevoegen; geen rechten op de geschiedenis', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(
        await rechten(trx, [
          'team',
          'teamlid',
          'medewerker',
          'audit',
          'team_geschiedenis',
          'teamlid_geschiedenis',
          'medewerker_geschiedenis',
          'persoon',
          'verslag',
          'verdeelregel',
          'afwezigheid',
          'ooit_ingelogd',
          'beheerdernaam',
          'gebruiksteller',
        ]),
      ).toEqual({
        team: 'SIUD',
        teamlid: 'SIUD',
        medewerker: 'SIUD',
        audit: 'I',
        team_geschiedenis: '',
        teamlid_geschiedenis: '',
        medewerker_geschiedenis: '',
        persoon: '',
        verslag: '',
        verdeelregel: 'S', // sinds migratie 0078 (AUD-014)
        afwezigheid: '',
        ooit_ingelogd: 'S', // sinds migratie 0070 (AUD-018)
        beheerdernaam: 'SI', // sinds migratie 0127; van de naam ook wijzigen
        gebruiksteller: 'SD', // sinds migratie 0128
      });
    });
  });

  it('van een melding alleen ID, team, toewijzing en status (BH8), en niets wijzigen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ kolom: string }>`
        select a.attname as kolom from pg_attribute a
        where a.attrelid = 'public.melding'::regclass and a.attnum > 0 and not a.attisdropped
          and has_column_privilege(${ROL}, 'public.melding', a.attname, 'SELECT')
        order by a.attname`.execute(trx);
      expect(rows.map((r) => r.kolom)).toEqual(['id', 'status', 'team', 'toegewezen_aan']);
      expect(await rechten(trx, ['melding'])).toEqual({ melding: '' });
    });
  });

  it('roept de schrijffunctie van de trigger aan, de app-rol niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ rol: string; mag: boolean }>`
        select r as rol, has_function_privilege(r, 'teambeheer_schrijven(text, text, text, text, text, jsonb)',
          'EXECUTE') as mag
        from unnest(array[${ROL}, 'app_vlietdorp', 'kennisgever_vlietdorp']) r order by r`.execute(trx);
      expect(rows).toEqual([
        { rol: 'app_vlietdorp', mag: false },
        { rol: 'kennisgever_vlietdorp', mag: false },
        { rol: ROL, mag: true },
      ]);
    });
  });

  it('een wijziging met de rol en de beheerder als actor: geschiedenis en audit met de beheerder, actortype medewerker', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const team = id('t-rol');
      await sql`set local role teambeheer_vlietdorp`.execute(trx);
      await alsBeheerder(trx, id('beheerder-bram'));
      await trx.insertInto('team').values({ id: team, naam: 'Team Rol' }).execute();
      await sql`reset role`.execute(trx);

      expect(
        await trx
          .selectFrom('team_geschiedenis')
          .select(['soort', 'actor', 'actortype'])
          .where('team', '=', team)
          .execute(),
      ).toEqual([{ soort: 'toevoegen', actor: id('beheerder-bram'), actortype: 'medewerker' }]);
      expect(
        await trx
          .selectFrom('audit')
          .select(['actor', 'actortype', 'handeling', 'doel'])
          .where('object_id', '=', team)
          .execute(),
      ).toEqual([
        { actor: id('beheerder-bram'), actortype: 'medewerker', handeling: 'toevoegen', doel: 'toegang inrichten' },
      ]);
    });
  });

  it('zonder actor faalt een wijziging met de rol: niets ongemerkt (ADR-0035)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role teambeheer_vlietdorp`.execute(trx);
      const fout = await probeer(trx, () =>
        trx
          .insertInto('team')
          .values({ id: id('t-zonder'), naam: 'Team Zonder' })
          .execute(),
      );
      expect(String(fout)).toMatch(/zonder actor: alleen de beheerrol/);
    });
  });

  it('up mag nog eens; up weigert als de rol ontbreekt (een volume van vóór deze migratie)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0027.up(trx);
      expect(await rechten(trx, ['team'])).toEqual({ team: 'SIUD' });

      await m0027.down(trx);
      expect(await rechten(trx, ['team', 'audit'])).toEqual({ team: '', audit: '' });

      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf kiest, geen invoer
      await sql`alter role teambeheer_vlietdorp rename to ${sql.id(`weg_${run}`)}`.execute(trx);
      expect(String(await probeer(trx, () => m0027.up(trx)))).toMatch(/rol teambeheer_vlietdorp ontbreekt/);
    });
  });
});
