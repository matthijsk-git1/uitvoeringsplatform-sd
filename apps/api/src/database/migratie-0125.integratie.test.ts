import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0125 from './migraties/0125-wijk-bij-adres.js';
import { wijkteamTerug } from '../testhulp/wijkteam-terug.testhulp.js';
import type { Schema } from './schema.js';

// Migratie 0125 (R-081; ADR-0027, aanvulling 2026-12-29): de wijk bij een adres. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
// Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const id = (naam: string) => `${naam}-${randomUUID().slice(0, 8)}`;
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

const zetMelding = async (trx: Transaction<Schema>, wijkcode: string | null, wijkuitkomst: string | null) => {
  const melding = id('m-0125');
  await trx
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2026-12-01',
      team: 'standaard',
      toegewezen_aan: null,
      wijkcode,
      wijkuitkomst,
    })
    .execute();
  return melding;
};
const uitkomstVan = async (trx: Transaction<Schema>, melding: string) =>
  (await trx.selectFrom('melding').select('wijkuitkomst').where('id', '=', melding).executeTakeFirstOrThrow())
    .wijkuitkomst;

describe('migratie 0125: de wijk bij een adres', () => {
  it('de app-rol leest de tabel, het beheer alleen de wijken, en geen enkele rol schrijft erin', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['wijk', 'adreswijk', 'wijktabel']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    // De beheerder leest sinds migratie 0126 de wijken en de peildatum, geen adressen.
    expect(rows.map((r) => r.recht)).toEqual([
      'app adreswijk SELECT',
      'app wijk SELECT',
      'app wijktabel SELECT',
      'teambeheer wijk SELECT',
      'teambeheer wijktabel SELECT',
    ]);
  });

  it('alleen de app-rol zet de wijk op een melding', async () => {
    const { rows } = await sql<{ rol: string }>`
      select r as rol from unnest(${sql.val(ROLLEN)}::text[]) r
      where has_column_privilege(r || '_vlietdorp', 'melding', 'wijkcode', 'UPDATE')
        or has_column_privilege(r || '_vlietdorp', 'melding', 'wijkuitkomst', 'UPDATE')`.execute(db);
    expect(rows.map((r) => r.rol)).toEqual(['app']);
  });

  it('een wijkcode staat er alleen als de wijk is gevonden', async () => {
    await inTransactie(async (trx) => {
      await zetMelding(trx, '051880', 'gevonden');
      await zetMelding(trx, null, 'geen adres');
      await zetMelding(trx, null, null);
      for (const [wijkcode, uitkomst] of [
        ['051880', 'geen adres'],
        [null, 'gevonden'],
        [null, 'iets anders'],
      ] as const)
        expect(await fout(trx, () => zetMelding(trx, wijkcode, uitkomst))).toContain('melding_wijkuitkomst_geldig');
    });
  });

  it('de wijk van een melding komt er één keer op, en verandert daarna niet meer, ook niet door de beheerrol', async () => {
    await inTransactie(async (trx) => {
      const zet = (melding: string, wijkcode: string | null, wijkuitkomst: string) =>
        trx.updateTable('melding').set({ wijkcode, wijkuitkomst }).where('id', '=', melding).execute();
      const melding = await zetMelding(trx, null, null);
      await zet(melding, '051880', 'gevonden');
      const zonder = await zetMelding(trx, null, null);
      await zet(zonder, null, 'geen adres');
      for (const m of [melding, zonder])
        expect(await fout(trx, () => zet(m, '051881', 'gevonden'))).toContain('ligt vast');
      expect(await fout(trx, () => zet(melding, '051880', 'gevonden'))).toBe('');
    });
  });

  it('weigert een adres dat niet klopt, en een wijziging van wat er is ingelezen', async () => {
    await inTransactie(async (trx) => {
      await trx.insertInto('wijk').values({ code: '051880', naam: 'Proefwijk' }).execute();
      const voegToe = (postcode: string, huisnummer: number, wijkcode: string, buurtcode: string) =>
        trx.insertInto('adreswijk').values({ postcode, huisnummer, wijkcode, buurtcode }).execute();
      await voegToe('9998ZX', 1, '051880', '05188001');
      expect(await fout(trx, () => voegToe('9998zx', 2, '051880', '05188001'))).toContain('postcode_geldig');
      expect(await fout(trx, () => voegToe('9998ZX', 0, '051880', '05188001'))).toContain('huisnummer_geldig');
      expect(await fout(trx, () => voegToe('9998ZX', 2, '051880', '05188101'))).toContain('buurt_in_wijk');
      expect(await fout(trx, () => voegToe('9998ZX', 2, '051899', '05189901'))).toContain('foreign key');

      await trx.insertInto('wijktabel').values({ peildatum: '2026-08-01', adressen: 1 }).execute();
      for (const opdracht of [sql`update wijktabel set adressen = 2`, sql`delete from wijktabel`])
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('elke keer inlezen is een nieuwe rij');
    });
  });

  it('terug en op, twee keer: een melding van ervoor krijgt een uitkomst, zodat niets haar alsnog oppakt', async () => {
    await inTransactie(async (trx) => {
      const met = await zetMelding(trx, 'W-NOORD', null);
      const zonder = await zetMelding(trx, null, null);
      await wijkteamTerug(trx);
      for (let i = 0; i < 2; i += 1) {
        await m0125.down(trx);
        await m0125.down(trx);
        await m0125.up(trx);
        await m0125.up(trx);
      }
      expect([await uitkomstVan(trx, met), await uitkomstVan(trx, zonder)]).toEqual(['gevonden', 'niet bepaald']);
    });
  });
});
