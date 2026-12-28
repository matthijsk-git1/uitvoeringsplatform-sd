import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InlogOpslag } from '../ik/adapters/database/inlog-opslag.js';
import { InlogVastleggen } from '../ik/application/inlog-vastleggen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0070 from './migraties/0070-ooit-ingelogd.js';
import type { Schema } from './schema.js';

// Migratie 0070 (R-009 en R-023; AUD-018): wie ooit inlogde. De beginstand komt uit de audittrail; daarna voegt de eerste inlog toe. Up is
// herhaalbaar; down kan terug (LES-0014). De migratie zelf als beheerrol in een transactie die altijd teruggaat (LES-0011); de
// inlog als app-rol, met een eigen synthetisch ID.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const run = randomUUID();

let beheerder: Kysely<Schema>;
let databases: GemeenteDatabases;

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  beheerder = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: 'gemeente_vlietdorp',
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
});

afterAll(async () => {
  await beheerder?.destroy();
  await databases?.onModuleDestroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    beheerder.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

const ingelogd = async (db: Kysely<Schema>, ...medewerkers: string[]) =>
  (
    await db
      .selectFrom('ooit_ingelogd')
      .select('medewerker')
      .where('medewerker', 'in', medewerkers)
      .orderBy('medewerker')
      .execute()
  ).map((r) => r.medewerker);

describe('migratie 0070 (AUD-018)', () => {
  it('de beginstand: wie als medewerker in de audittrail staat, logde ooit in; een persoon en het systeem niet', async () => {
    const [medewerker, persoon, systeem] = [`a-${run}`, `b-${run}`, `c-${run}`];
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0070.down(trx);
      await m0070.down(trx);
      for (const [actor, actortype] of [
        [medewerker, 'medewerker'],
        [medewerker, 'medewerker'],
        [persoon, 'persoon'],
        [systeem, 'systeem'],
      ]) {
        await sql`insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
          values ('vlietdorp', ${actor}, ${actortype}, 'raadplegen', 'team', ${run}, 'werk verdelen')`.execute(trx);
      }

      await m0070.up(trx);
      await m0070.up(trx);

      expect(await ingelogd(trx, medewerker, persoon, systeem)).toEqual([medewerker]);
    });
  });

  it('de app-rol leest en voegt toe, teambeheer leest, een ander niets', async () => {
    const { rows } = await sql<{ rol: string; rechten: string | null }>`
      select r as rol, (select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) p
        where has_table_privilege(r, 'ooit_ingelogd', p)) as rechten
      from unnest(array['app_vlietdorp', 'teambeheer_vlietdorp', 'kennisgever_vlietdorp', 'vernietiger_vlietdorp']) r
      order by r`.execute(beheerder);
    expect(rows).toEqual([
      { rol: 'app_vlietdorp', rechten: 'INSERT,SELECT' },
      { rol: 'kennisgever_vlietdorp', rechten: null },
      { rol: 'teambeheer_vlietdorp', rechten: 'SELECT' },
      { rol: 'vernietiger_vlietdorp', rechten: null },
    ]);
  });
});

describe('de eerste inlog in de database (AUD-018)', () => {
  it('vijf keer tegelijk en daarna nog eens: één rij en één auditregel, alleen in de eigen gemeente', async () => {
    const id = `inlog-${run}`;
    const vastleggen = new InlogVastleggen(new InlogOpslag(databases), {
      fout: (_gemeente, tekst, oorzaak) => {
        throw new Error(tekst, { cause: oorzaak });
      },
    });
    const gebruiker = { id, gemeente: vlietdorp, rollen: ['consulent'] };

    await Promise.all(Array.from({ length: 5 }, () => vastleggen.legVast(gebruiker)));
    await vastleggen.legVast(gebruiker);

    expect(await ingelogd(databases.voor(vlietdorp), id)).toEqual([id]);
    expect(await ingelogd(databases.voor(heuvelstad), id)).toEqual([]);
    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', id)
      .execute();
    expect(audit).toEqual([
      {
        actor: 'inloggen',
        actortype: 'systeem',
        handeling: 'eerste inlog vastleggen',
        objecttype: 'medewerker',
        doel: 'werk verdelen',
      },
    ]);
  });
});
