import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0019 from './migraties/0019-actortype-inlog.js';
import type { Schema } from './schema.js';

// Migratie 0019 (ADR-0025, aanvulling 2026-11-12): de check op `audit.actortype` kent ook `inlog`. Alleen de check
// verandert; geen auditregel wordt gewijzigd of verwijderd. De database is al gemigreerd. De test zet daarom in één
// transactie als beheerrol de stand van vóór 0019 terug (down), probeert een regel met `inlog` en draait up; aan
// het eind gaat de hele transactie terug. Zo blijft de gedeelde database zoals hij was (LES-0011). Synthetische ID's.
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

/** Voert de stappen uit in een transactie die altijd teruggaat. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** Het aantal auditregels en een vingerafdruk van alle regels, om te zien dat er geen regel verandert. */
const stand = async (trx: Transaction<Schema>) =>
  (
    await sql<{ aantal: string; inhoud: string | null }>`
      select count(*) as aantal, md5(string_agg(a::text, '|' order by a.id)) as inhoud from audit a`.execute(trx)
  ).rows[0];

const regelMet = (trx: Transaction<Schema>, actortype: string, naam: string) =>
  sql`insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
    values ('vlietdorp', ${id('u-inlog')}, ${actortype}, 'raadplegen', 'persoon', ${id(naam)}, 'melden')`.execute(trx);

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

describe('migratie 0019: actortype inlog', () => {
  it('vóór 0019 weigert de check een regel met inlog, erna niet; bestaande regels blijven precies gelijk', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0019.down(trx);
      expect(String(await probeer(trx, () => regelMet(trx, 'inlog', 'voor')))).toMatch(/audit_actortype_geldig/);
      const voor = await stand(trx);

      await m0019.up(trx);

      expect(await stand(trx)).toEqual(voor);
      await regelMet(trx, 'inlog', 'na');
      const rij = await sql<{ actor: string; actortype: string }>`select actor, actortype from audit
        where object_id = ${id('na')}`.execute(trx);
      expect(rij.rows).toEqual([{ actor: id('u-inlog'), actortype: 'inlog' }]);
      // Een onbekend actortype blijft geweigerd.
      expect(String(await probeer(trx, () => regelMet(trx, 'bezoeker', 'onbekend')))).toMatch(/audit_actortype_geldig/);
    });
  });

  it('up mag twee keer (na een herstel uit een oudere back-up); down laat regels met inlog staan en weigert nieuwe', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0019.up(trx);
      await m0019.up(trx);
      await regelMet(trx, 'inlog', 'blijft');
      const voor = await stand(trx);

      await m0019.down(trx);

      expect(await stand(trx)).toEqual(voor);
      expect(String(await probeer(trx, () => regelMet(trx, 'inlog', 'nieuw')))).toMatch(/audit_actortype_geldig/);
      await regelMet(trx, 'persoon', 'persoon');
    });
  });
});
