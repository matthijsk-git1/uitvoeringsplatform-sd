import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, maakJeugdLeeg, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0062 from './migraties/0062-jeugdaanvraag-intrekken.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0062 (R-049 van jeugd; ADR-0045, aanvulling Jeugd): wie een intrekking ziet en schrijft, het bericht erbij, en dat up en down
// herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `JA-0062` van `ouder-0062`. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdaanvraagKlaar(trx, '0062');
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const INTREKKING = {
  aanvraag: 'JA-0062',
  ingetrokken_op: '2027-02-10',
  weg: 'telefoon',
  actor: 'u-jasmijn',
  tijdstip: '2027-02-10T09:00:00Z',
};
const trekIn = (trx: Transaction<Schema>, anders: Partial<typeof INTREKKING> = {}) =>
  trx
    .insertInto('jeugdintrekking')
    .values({ ...INTREKKING, ...anders })
    .execute();
const bericht = (trx: Transaction<Schema>, soort: string, datum: string | null) =>
  foutVan(trx, () =>
    trx
      .insertInto('jeugdbericht')
      .values({
        id: 'bericht-0062',
        aanvraag: 'JA-0062',
        persoon: 'ouder-0062',
        soort,
        inhoud: '{}',
        datum,
        toegankelijk_op: '2027-02-10T09:00:00Z',
      })
      .execute(),
  );

describe('migratie 0062: een aanvraag jeugdhulp intrekken', () => {
  it('alleen de app-rol leest en voegt toe; niemand wijzigt of verwijdert er een', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ recht: string }>`
        select rol || ' ' || lower(p) as recht
        from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
          unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
        where has_table_privilege(rol || '_vlietdorp', 'jeugdintrekking', p)`.execute(trx);
      expect(rows.map((r) => r.recht).sort()).toEqual(['app insert', 'app select']);
    });
  });

  it('één per aanvraag, met een manier uit de lijst en niet later dan de dag van vastleggen in Nederlandse tijd', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await foutVan(trx, () => trekIn(trx, { aanvraag: 'JA-onbekend' }))).toMatch(/fkey/);
      expect(await foutVan(trx, () => trekIn(trx, { weg: 'portaal' }))).toMatch(/weg_geldig/);
      expect(await foutVan(trx, () => trekIn(trx, { ingetrokken_op: '2027-02-11' }))).toMatch(/niet_in_de_toekomst/);
      const netNaMiddernacht = { ingetrokken_op: '2027-02-11', tijdstip: '2027-02-10T23:30:00Z' };
      expect(await foutVan(trx, () => trekIn(trx, netNaMiddernacht))).toBe('');
      await trekIn(trx);
      expect(await foutVan(trx, () => trekIn(trx))).toMatch(/pkey/);
    });
  });

  it('het bericht `aanvraag ingetrokken` heeft geen datum voor de mail, en elk ander bericht wel', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await bericht(trx, 'aanvraag ingetrokken', null)).toBe('');
      expect(await bericht(trx, 'aanvraag ingetrokken', '2027-02-10')).toMatch(/datum_klopt/);
      expect(await bericht(trx, 'ontvangstbevestiging', '2027-02-10')).toBe('');
      expect(await bericht(trx, 'ontvangstbevestiging', null)).toMatch(/datum_klopt/);
      expect(await bericht(trx, 'iets anders', '2027-02-10')).toMatch(/soort_geldig/);
    });
  });

  it('up mag twee keer; down weigert zolang er iets is ingetrokken, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await trekIn(trx);
      await m0062.up(trx);
      expect(await foutVan(trx, () => m0062.down(trx))).toContain('er is een aanvraag jeugdhulp ingetrokken');
      await trx.deleteFrom('jeugdintrekking').execute();
      await m0119.down(trx);
      await m0117.down(trx);
      await m0062.down(trx);
      await m0062.down(trx);
      expect(await bericht(trx, 'aanvraag ingetrokken', '2027-02-10')).toMatch(/soort_geldig/);
      expect(await bericht(trx, 'ontvangstbevestiging', null)).toMatch(/null value|not-null/);
      await m0062.up(trx);
      await trekIn(trx);
    });
  });
});
