import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0054 from './migraties/0054-aanbieding-op-verslagversie.js';
import type { Schema } from './schema.js';

// Migratie 0054 (R-028; ADR-0037, aanvulling 2026-12-23): `aanbieding.verslagversie`. Een rij van vóór de migratie, zoals
// uit een oudere back-up, houdt null; up is herhaalbaar en down kan terug (LES-0014). Als beheerrol in een transactie die
// altijd teruggaat (LES-0011).
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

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

const AANVRAAG = 'A-M0054';

/** Een aanvraag met een eerste versie van het concept, aangeboden zoals vóór de migratie: zonder `verslagversie`. */
async function aangebodenZonderVersie(trx: Transaction<Schema>): Promise<void> {
  await sql`insert into melding (id, meldingsdatum, team) values ('M-M0054', '2027-01-11', 'standaard')`.execute(trx);
  await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
    values (${AANVRAAG}, 'M-M0054', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
  for (const volgnummer of [1, 2]) {
    await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
      values (${AANVRAAG}, ${volgnummer}, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
  }
  await sql`insert into aanbieding (aanvraag, volgnummer, aangeboden_door, aangeboden_op)
    values (${AANVRAAG}, 1, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
}

const aanbiedingen = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('aanbieding')
    .select(['volgnummer', 'verslagversie'])
    .where('aanvraag', '=', AANVRAAG)
    .orderBy('volgnummer')
    .execute();

describe('migratie 0054: een aanbieding legt de versie van het verslag vast', () => {
  it('een rij van vóór de migratie blijft staan, zonder versie; up kan nog een keer en verandert niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0054.down(trx);
      await aangebodenZonderVersie(trx);
      await m0054.up(trx);
      expect(await aanbiedingen(trx)).toEqual([{ volgnummer: 1, verslagversie: null }]);

      await trx
        .insertInto('aanbieding')
        .values({
          aanvraag: AANVRAAG,
          volgnummer: 2,
          verslagversie: 3,
          aangeboden_door: 'C-15',
          aangeboden_op: '2027-02-10T09:00:00Z',
        })
        .execute();
      await m0054.up(trx);
      expect(await aanbiedingen(trx)).toEqual([
        { volgnummer: 1, verslagversie: null },
        { volgnummer: 2, verslagversie: 3 },
      ]);
    });
  });

  it('nul (geen verslag) mag, een negatieve versie niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aangebodenZonderVersie(trx);
      await sql`update aanbieding set verslagversie = 0 where aanvraag = ${AANVRAAG}`.execute(trx);
      await sql`savepoint poging`.execute(trx);
      await expect(
        sql`update aanbieding set verslagversie = -1 where aanvraag = ${AANVRAAG}`.execute(trx),
      ).rejects.toThrow(/aanbieding_verslagversie_geldig/);
      await sql`rollback to savepoint poging`.execute(trx);
    });
  });

  it('de app-rol leest de versie en voegt haar toe, en wijzigt haar niet', async () => {
    const { rows } = await sql<{ recht: string }>`
      select rol || ' ' || lower(p) as recht
      from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
        unnest(array['SELECT', 'INSERT', 'UPDATE']) p
      where has_column_privilege(rol || '_vlietdorp', 'aanbieding', 'verslagversie', p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(['app insert', 'app select']);
  });
});
