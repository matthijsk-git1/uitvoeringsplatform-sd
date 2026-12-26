import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0026 from './migraties/0026-geschiedenis-teams.js';
import * as m0077 from './migraties/0077-geschiedenis-van-een-team.js';
import type { Schema } from './schema.js';

// Migratie 0026 (R-023; ADR-0035, BH5 B en BH6 B): de geschiedenis van teams, lidmaatschappen en medewerkers, en de
// trigger die bij elke wijziging een rij in de geschiedenis en een auditregel schrijft, langs elk pad (LES-0009). De
// database is al gemigreerd. Alles als beheerrol in één transactie die altijd teruggaat, zodat de gedeelde database
// blijft zoals hij was (LES-0011); een andere rol met `set local role`. Synthetische ID's en namen.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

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

const ikZelf = async (trx: Transaction<Schema>) =>
  (await sql<{ rol: string }>`select current_user as rol`.execute(trx)).rows[0]?.rol ?? '';

/** De auditregels die de trigger schreef over deze objecten, in volgorde. */
const auditOver = (trx: Transaction<Schema>, ...objecten: string[]) =>
  trx
    .selectFrom('audit')
    .select(['gemeente', 'actor', 'actortype', 'handeling', 'objecttype', 'object_id', 'doel'])
    .where('object_id', 'in', objecten)
    .orderBy('id')
    .execute();

/** Zoals de beheerroutes (stap 4): actor en doel als instelling van de transactie. */
const alsBeheerder = (trx: Transaction<Schema>, actor: string, doel = 'toegang inrichten') =>
  sql`select set_config('uitvoeringsplatform.actor', ${actor}, true), set_config('uitvoeringsplatform.doel', ${doel}, true)`.execute(
    trx,
  );

describe('migratie 0026: geschiedenis van teams, lidmaatschappen en medewerkers', () => {
  it('de beheerrol zonder actor (lokaal.sh, testdrivers): elke wijziging een rij in de geschiedenis en een auditregel als beheer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const zelf = await ikZelf(trx);
      const team = id('t-pad');
      const mw = id('m-pad');
      await trx.insertInto('team').values({ id: team, naam: 'Team Pad' }).execute();
      await trx.updateTable('team').set({ naam: 'Team Pad Nieuw' }).where('id', '=', team).execute();
      await trx.insertInto('medewerker').values({ id: mw, weergavenaam: 'Piet Synthetisch' }).execute();
      await trx.updateTable('medewerker').set({ weergavenaam: 'Pieta Synthetisch' }).where('id', '=', mw).execute();
      await trx.insertInto('teamlid').values({ team, medewerker: mw, rol: 'consulent' }).execute();
      await trx.deleteFrom('teamlid').where('team', '=', team).execute();
      await trx.deleteFrom('medewerker').where('id', '=', mw).execute();

      const metActor = { actor: zelf, actortype: 'beheer' };
      expect(
        await trx
          .selectFrom('team_geschiedenis')
          .select(['soort', 'team', 'naam', 'actor', 'actortype'])
          .where('team', '=', team)
          .orderBy('id')
          .execute(),
      ).toEqual([
        { soort: 'toevoegen', team, naam: 'Team Pad', ...metActor },
        { soort: 'wijzigen', team, naam: 'Team Pad Nieuw', ...metActor },
      ]);
      expect(
        await trx
          .selectFrom('teamlid_geschiedenis')
          .select(['soort', 'team', 'medewerker', 'rol', 'actor', 'actortype'])
          .where('team', '=', team)
          .orderBy('id')
          .execute(),
      ).toEqual([
        { soort: 'toevoegen', team, medewerker: mw, rol: 'consulent', ...metActor },
        { soort: 'verwijderen', team, medewerker: mw, rol: 'consulent', ...metActor },
      ]);
      expect(
        await trx
          .selectFrom('medewerker_geschiedenis')
          .select(['soort', 'medewerker', 'weergavenaam', 'actor', 'actortype'])
          .where('medewerker', '=', mw)
          .orderBy('id')
          .execute(),
      ).toEqual([
        { soort: 'toevoegen', medewerker: mw, weergavenaam: 'Piet Synthetisch', ...metActor },
        { soort: 'wijzigen', medewerker: mw, weergavenaam: 'Pieta Synthetisch', ...metActor },
        { soort: 'verwijderen', medewerker: mw, weergavenaam: null, ...metActor },
      ]);
      const regel = (handeling: string, objecttype: string, objectId: string) => ({
        gemeente: 'vlietdorp',
        ...metActor,
        handeling,
        objecttype,
        object_id: objectId,
        doel: 'toegang inrichten',
      });
      // Alleen interne ID's in de audit, nooit een naam (BE-I2).
      expect(await auditOver(trx, team, mw)).toEqual([
        regel('toevoegen', 'team', team),
        regel('wijzigen', 'team', team),
        regel('toevoegen', 'medewerker', mw),
        regel('wijzigen', 'medewerker', mw),
        regel('toevoegen', 'teamlid', team),
        regel('verwijderen', 'teamlid', team),
        regel('verwijderen', 'medewerker', mw),
      ]);
      const tijdstippen = await trx
        .selectFrom('team_geschiedenis')
        .select('tijdstip')
        .where('team', '=', team)
        .execute();
      for (const { tijdstip } of tijdstippen) expect(tijdstip).toBeInstanceOf(Date);
    });
  });

  it('met actor en doel uit de transactie (de beheerroutes): de beheerder als actor, actortype medewerker', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const team = id('t-route');
      await alsBeheerder(trx, id('beheerder-bram'));
      await trx.insertInto('team').values({ id: team, naam: 'Team Route' }).execute();

      expect(
        await trx.selectFrom('team_geschiedenis').select(['actor', 'actortype']).where('team', '=', team).execute(),
      ).toEqual([{ actor: id('beheerder-bram'), actortype: 'medewerker' }]);
      expect(await auditOver(trx, team)).toEqual([
        {
          gemeente: 'vlietdorp',
          actor: id('beheerder-bram'),
          actortype: 'medewerker',
          handeling: 'toevoegen',
          objecttype: 'team',
          object_id: team,
          doel: 'toegang inrichten',
        },
      ]);
    });
  });

  it('een ander doel dan toegang inrichten: een fout, en niets veranderd', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await alsBeheerder(trx, id('beheerder-bram'), 'werk verdelen');
      const fout = await probeer(trx, () =>
        trx
          .insertInto('team')
          .values({ id: id('t-doel'), naam: 'Team Doel' })
          .execute(),
      );
      expect(String(fout)).toMatch(/ander doel dan toegang inrichten/);
    });
  });

  it('een andere rol zonder actor: een fout; en met actor mag ze de schrijffunctie niet aanroepen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rol = `proefrol_${run}`;
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf maakt, geen invoer
      await sql`create role ${sql.id(rol)} nologin`.execute(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf maakt, geen invoer
      await sql`grant select, insert on team to ${sql.id(rol)}`.execute(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een rolnaam die deze test zelf maakt, geen invoer
      await sql`set local role ${sql.id(rol)}`.execute(trx);

      const zonderActor = await probeer(trx, () =>
        trx
          .insertInto('team')
          .values({ id: id('t-rol'), naam: 'Team Rol' })
          .execute(),
      );
      expect(String(zonderActor)).toMatch(/zonder actor: alleen de beheerrol/);

      await alsBeheerder(trx, id('beheerder-bram'));
      const metActor = await probeer(trx, () =>
        trx
          .insertInto('team')
          .values({ id: id('t-rol'), naam: 'Team Rol' })
          .execute(),
      );
      expect(String(metActor)).toMatch(/permission denied for function teambeheer_schrijven/);
      await sql`reset role`.execute(trx);
    });
  });

  it('de app-rol heeft geen rechten op de geschiedenis en de schrijffunctie', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<Record<string, boolean>>`select
          bool_or(has_table_privilege('app_vlietdorp', t, p)) as tabel,
          has_function_privilege('app_vlietdorp',
            'teambeheer_schrijven(text, text, text, text, text, jsonb)', 'EXECUTE') as functie
        from unnest(array['team_geschiedenis', 'teamlid_geschiedenis', 'medewerker_geschiedenis']) t,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p`.execute(trx);
      expect(rows).toEqual([{ tabel: false, functie: false }]);
    });
  });

  it('de schrijffunctie werkt alleen vanuit de trigger, ook voor de beheerrol', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = await probeer(trx, () =>
        sql`select teambeheer_schrijven('team', 'toevoegen', 'nep', 'beheer', 'toegang inrichten',
          ${JSON.stringify({ id: id('t-nep'), naam: 'Nep' })}::jsonb)`.execute(trx),
      );
      expect(String(fout)).toMatch(/alleen de trigger/);
    });
  });

  it.each([
    ['wijzigen', (g: string) => `update ${g} set soort = soort`],
    ['verwijderen', (g: string) => `delete from ${g}`],
    ['legen', (g: string) => `truncate ${g}`],
  ])('de geschiedenis groeit alleen: %s weigert, ook voor de beheerrol', async (_soort, opdracht) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // In elke geschiedenis minstens één rij, anders vuurt een rij-trigger niet.
      await trx
        .insertInto('team')
        .values({ id: id('t-groei'), naam: 'Team Groei' })
        .execute();
      await trx
        .insertInto('medewerker')
        .values({ id: id('m-groei'), weergavenaam: 'Gijs Synthetisch' })
        .execute();
      await trx
        .insertInto('teamlid')
        .values({ team: id('t-groei'), medewerker: id('m-groei'), rol: 'consulent' })
        .execute();
      for (const tabel of ['team_geschiedenis', 'teamlid_geschiedenis', 'medewerker_geschiedenis']) {
        // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdracht uit deze test
        const fout = await probeer(trx, () => sql.raw(opdracht(tabel)).execute(trx));
        expect(String(fout), tabel).toMatch(/de geschiedenis groeit alleen/);
      }
    });
  });

  it.each(['team', 'teamlid', 'medewerker'])('legen van %s weigert: dat laat geen geschiedenis na', async (tabel) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tabelnaam uit deze test
      const fout = await probeer(trx, () => sql.raw(`truncate ${tabel} cascade`).execute(trx));
      expect(String(fout)).toMatch(/legen van .* kan niet/);
    });
  });

  it('een sleutel verandert niet; een wijziging zonder verschil legt niets vast', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const team = id('t-sleutel');
      const mw = id('m-sleutel');
      await trx.insertInto('team').values({ id: team, naam: 'Team Sleutel' }).execute();
      await trx.insertInto('medewerker').values({ id: mw, weergavenaam: 'Sanne Synthetisch' }).execute();
      await trx.insertInto('teamlid').values({ team, medewerker: mw, rol: 'consulent' }).execute();

      // Een team zonder leden: bij een team met leden weigert eerst de foreign key van teamlid.
      const leeg = id('t-leeg');
      await trx.insertInto('team').values({ id: leeg, naam: 'Team Leeg' }).execute();
      for (const [omschrijving, stap] of [
        [
          'team',
          () =>
            trx
              .updateTable('team')
              .set({ id: id('t-ander') })
              .where('id', '=', leeg)
              .execute(),
        ],
        [
          'medewerker',
          () =>
            trx
              .updateTable('medewerker')
              .set({ id: id('m-ander') })
              .where('id', '=', mw)
              .execute(),
        ],
        ['teamlid', () => trx.updateTable('teamlid').set({ rol: 'teamleider' }).where('team', '=', team).execute()],
      ] as const) {
        expect(String(await probeer(trx, stap)), omschrijving).toMatch(/de sleutel van .* verandert niet/);
      }

      await trx.updateTable('team').set({ naam: 'Team Sleutel' }).where('id', '=', team).execute();
      expect(await trx.selectFrom('team_geschiedenis').select('soort').where('team', '=', team).execute()).toEqual([
        { soort: 'toevoegen' },
      ]);
    });
  });

  it('down haalt alles weg; up geeft elke rij zonder geschiedenis een beginstand, zonder auditregel', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // De view van migratie 0077 leest deze geschiedenis; terug gaat altijd in omgekeerde volgorde.
      await m0077.down(trx);
      await m0026.down(trx);
      const team = id('t-oud');
      const mw = id('m-oud');
      await trx.insertInto('team').values({ id: team, naam: 'Team Oud' }).execute();
      await trx.insertInto('medewerker').values({ id: mw, weergavenaam: 'Olga Synthetisch' }).execute();
      await trx.insertInto('teamlid').values({ team, medewerker: mw, rol: 'teamleider' }).execute();

      await m0026.up(trx);

      const beginstand = { soort: 'beginstand', tijdstip: null, actor: null, actortype: null };
      expect(
        await trx
          .selectFrom('team_geschiedenis')
          .select(['soort', 'tijdstip', 'actor', 'actortype', 'naam'])
          .where('team', '=', team)
          .execute(),
      ).toEqual([{ ...beginstand, naam: 'Team Oud' }]);
      expect(
        await trx
          .selectFrom('teamlid_geschiedenis')
          .select(['soort', 'tijdstip', 'actor', 'actortype', 'rol'])
          .where('team', '=', team)
          .execute(),
      ).toEqual([{ ...beginstand, rol: 'teamleider' }]);
      expect(
        await trx
          .selectFrom('medewerker_geschiedenis')
          .select(['soort', 'tijdstip', 'actor', 'actortype', 'weergavenaam'])
          .where('medewerker', '=', mw)
          .execute(),
      ).toEqual([{ ...beginstand, weergavenaam: 'Olga Synthetisch' }]);
      expect(await auditOver(trx, team, mw)).toEqual([]);

      // De trigger werkt weer.
      await trx.updateTable('team').set({ naam: 'Team Oud Nieuw' }).where('id', '=', team).execute();
      expect(await auditOver(trx, team)).toHaveLength(1);
    });
  });

  it('up mag nog eens op een schema dat al nieuw is (na een herstel uit een oudere back-up): niets erbij', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await trx
        .insertInto('team')
        .values({ id: id('t-nogmaals'), naam: 'Team Nogmaals' })
        .execute();
      // Alleen wat deze test en de migratie raken: andere tests schrijven tegelijk in dezelfde database (LES-0011).
      const tel = async () =>
        Number(
          (
            await sql<{ aantal: string }>`select
                (select count(*) from team_geschiedenis where soort = 'beginstand' or team like ${`%-${run}`})
              + (select count(*) from teamlid_geschiedenis where soort = 'beginstand')
              + (select count(*) from medewerker_geschiedenis where soort = 'beginstand')
              + (select count(*) from audit where object_id like ${`%-${run}`}) as aantal`.execute(trx)
          ).rows[0]?.aantal,
        );
      const voor = await tel();

      await m0026.up(trx);
      await m0026.up(trx);

      expect(await tel()).toBe(voor);
      await trx
        .insertInto('team')
        .values({ id: id('t-erna'), naam: 'Team Erna' })
        .execute();
      expect(await auditOver(trx, id('t-erna'))).toHaveLength(1);
    });
  });
});
