import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { leesMeldingId } from '../wmo-melding/adapters/http/werkvoorraad.controller.js';
import * as m0023 from './migraties/0023-team-id-vorm.js';
import type { Schema } from './schema.js';

// Migratie 0023 (#264; besluit B4): de vorm van het team-ID als check op `team.id`. De database is al gemigreerd. De
// test zet daarom in één transactie als beheerrol de stand van vóór 0023 terug (down), en aan het eind gaat de hele
// transactie terug. Zo blijft de gedeelde database zoals hij was (LES-0011). Een team met een spatie staat alleen
// binnen die transactie.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);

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

/** Voert de stappen uit in een transactie die altijd teruggaat. */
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

const team = (trx: Transaction<Schema>, id: string) =>
  trx.insertInto('team').values({ id, naam: 'Synthetisch team migratie 0023' }).execute();

/** Of de API dit ID in het pad leest (`leesMeldingId`, ook voor het team bij overdragen). */
function leesbaar(id: string): boolean {
  try {
    leesMeldingId(id);
    return true;
  } catch {
    return false;
  }
}

describe('migratie 0023: de vorm van team.id', () => {
  const goed = [`T-${run}`, `demo-noord-${run}`, `${run}-${'x'.repeat(64 - run.length - 1)}`];
  const fout = [
    `Team Noord-${run}`,
    `team/${run}`,
    `team;${run}`,
    `tëam-${run}`,
    `${run}${'x'.repeat(65 - run.length)}`,
  ];

  it("de database neemt precies de ID's aan die de API in het pad leest", async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      for (const id of goed) {
        expect(leesbaar(id)).toBe(true);
        expect(await probeer(trx, () => team(trx, id))).toBeUndefined();
      }
      for (const id of fout) {
        expect(leesbaar(id)).toBe(false);
        expect(String(await probeer(trx, () => team(trx, id)))).toMatch(/team_id_vorm/);
      }
      // Een leeg ID ook niet.
      expect(String(await probeer(trx, () => team(trx, '')))).toMatch(/team_id_vorm/);
    });
  });

  it('vóór 0023 kan een team met een spatie; staat er zo een, dan weigert up met een melding zonder het ID', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0023.down(trx);
      const id = `Team Noord-${run}`;
      await team(trx, id);

      const weigering = await probeer(trx, () => m0023.up(trx));

      expect(String(weigering)).toMatch(/1 team\(s\) met een ID dat niet alleen uit letters, cijfers en streepjes/);
      expect(String(weigering)).toMatch(/pnpm infra:down/);
      expect(String(weigering)).not.toContain(run);
      // up is na de weigering niet half gebeurd: het team staat er nog en de check is er niet.
      const check = await sql<{ aantal: string }>`select count(*) as aantal from pg_constraint
        where conname = 'team_id_vorm'`.execute(trx);
      expect(check.rows).toEqual([{ aantal: '0' }]);
      const rij = await trx.selectFrom('team').select('id').where('id', '=', id).executeTakeFirst();
      expect(rij).toEqual({ id });
    });
  });

  it('up mag twee keer (na een herstel uit een back-up van na 0023); down en weer up', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0023.up(trx);
      await m0023.up(trx);
      await m0023.down(trx);
      await m0023.down(trx);
      await m0023.up(trx);

      expect(String(await probeer(trx, () => team(trx, `Team Noord-${run}`)))).toMatch(/team_id_vorm/);
    });
  });
});
