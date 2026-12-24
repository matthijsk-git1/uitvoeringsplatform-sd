import { randomInt, randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { NAAMGENOTEN, ONBEKEND_BSN, TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { haaltElfproef } from '../personen/domain/koppelen.js';
import {
  synthetischNummer,
  TESTBSN_ANDERE_GEMEENTE,
  TESTBSN_ZONDER_PERSOON,
  TESTNUMMER_ZONDER_ELFPROEF,
} from '../testhulp/bsn.testhulp.js';
import * as m0022 from './migraties/0022-bsn-elfproef.js';
import type { Schema } from './schema.js';

// Migratie 0022 (stap B5 van docs/ontwerp/plan-testgegevens-brp-v.md): de elfproef als check op `persoon.bsn`. De
// database is al gemigreerd. De test zet daarom in één transactie als beheerrol de stand van vóór 0022 terug (down),
// en aan het eind gaat de hele transactie terug. Zo blijft de gedeelde database zoals hij was (LES-0011). Een rij die
// de elfproef niet haalt, staat alleen binnen die transactie.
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

/** Een persoon met dit nummer; binnen de transactie, die teruggaat. */
async function persoonMet(trx: Transaction<Schema>, bsn: string | null): Promise<void> {
  const herkomst = async () =>
    (await trx.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()).id;
  await trx
    .insertInto('persoon')
    .values({
      id: `P-0022-${run}-${randomUUID()}`,
      bsn,
      bsn_herkomst: bsn === null ? null : await herkomst(),
      gegevens_herkomst: await herkomst(),
    })
    .execute();
}

/** Of het nummer al bij een persoon staat; dan kan de test het niet gebruiken (unieke sleutel). */
async function inGebruik(trx: Transaction<Schema>, bsn: string): Promise<boolean> {
  const rij = await trx.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst();
  return rij !== undefined;
}

describe('migratie 0022: de elfproef op persoon.bsn', () => {
  // Dezelfde formule in de database als in `haaltElfproef` (B-034): de vaste nummers uit de tests, de randen en een
  // steekproef van willekeurige nummers. Buiten negen cijfers zegt de functie false, en bij null null.
  it('de functie in de database geeft hetzelfde als haaltElfproef', async () => {
    const nummers = [
      ...Object.values(TESTINWONERS).map((inwoner) => inwoner.bsn),
      ...Object.values(NAAMGENOTEN).map((inwoner) => inwoner.bsn),
      ONBEKEND_BSN,
      TESTBSN_ANDERE_GEMEENTE,
      TESTBSN_ZONDER_PERSOON,
      TESTNUMMER_ZONDER_ELFPROEF,
      '000000000',
      '999999999',
      '111111110',
      ...Array.from({ length: 50 }, () => synthetischNummer()),
      ...Array.from({ length: 2000 }, () => String(randomInt(1_000_000_000)).padStart(9, '0')),
    ];
    const { rows } = await sql<{ bsn: string; haalt: boolean }>`
      select n as bsn, bsn_haalt_elfproef(n) as haalt from unnest(${nummers}::text[]) as n`.execute(db);

    expect(rows.map((r) => [r.bsn, r.haalt])).toEqual(nummers.map((n) => [n, haaltElfproef(n)]));
    expect(rows.some((r) => r.haalt)).toBe(true);
    expect(rows.some((r) => !r.haalt)).toBe(true);

    const anders = await sql<{ kort: boolean; letters: boolean; leeg: boolean | null }>`
      select bsn_haalt_elfproef('12345678') as kort, bsn_haalt_elfproef('99999032a') as letters,
        bsn_haalt_elfproef(null) as leeg`.execute(db);
    expect(anders.rows).toEqual([{ kort: false, letters: false, leeg: null }]);
  });

  it('na 0022 weigert de database een BSN zonder elfproef; een BSN met elfproef en een persoon zonder BSN kunnen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const fout = await probeer(trx, () => persoonMet(trx, TESTNUMMER_ZONDER_ELFPROEF));
      expect(String(fout)).toMatch(/persoon_bsn_elfproef/);
      expect(String(fout)).not.toContain(TESTNUMMER_ZONDER_ELFPROEF);
      // Geen negen cijfers: dan noemt de fout de check op negen cijfers, niet die op de elfproef.
      expect(String(await probeer(trx, () => persoonMet(trx, '12345678')))).toMatch(/persoon_bsn_negen_cijfers/);

      // Een nummer dat de elfproef haalt en nog bij niemand staat (binnen de transactie, die teruggaat).
      const vrij = [ONBEKEND_BSN, TESTBSN_ZONDER_PERSOON, TESTBSN_ANDERE_GEMEENTE];
      let gebruikt: string | undefined;
      for (const bsn of vrij) if (!(await inGebruik(trx, bsn))) gebruikt ??= bsn;
      if (gebruikt === undefined) throw new Error('geen vrij nummer voor de test');
      await persoonMet(trx, gebruikt);
      await persoonMet(trx, null);
    });
  });

  it('vóór 0022 kan een BSN zonder elfproef; staat er zo een, dan weigert up met een melding zonder het nummer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0022.down(trx);
      const nummer = synthetischNummer();
      await persoonMet(trx, nummer);

      const fout = await probeer(trx, () => m0022.up(trx));

      expect(String(fout)).toMatch(/1 rij\(en\) met een BSN dat de elfproef niet haalt/);
      expect(String(fout)).toMatch(/pnpm infra:down/);
      expect(String(fout)).not.toContain(nummer);
      // up is na de weigering niet half gebeurd: de rij staat er nog en de check is er niet.
      const check = await sql<{ aantal: string }>`select count(*) as aantal from pg_constraint
        where conname = 'persoon_bsn_elfproef'`.execute(trx);
      expect(check.rows).toEqual([{ aantal: '0' }]);
      expect(await inGebruik(trx, nummer)).toBe(true);
    });
  });

  it('up mag twee keer (na een herstel uit een back-up van na 0022); down en weer up', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0022.up(trx);
      await m0022.up(trx);
      await m0022.down(trx);
      await m0022.down(trx);
      await persoonMet(trx, null);
      await m0022.up(trx);

      expect(String(await probeer(trx, () => persoonMet(trx, TESTNUMMER_ZONDER_ELFPROEF)))).toMatch(
        /persoon_bsn_elfproef/,
      );
    });
  });
});
