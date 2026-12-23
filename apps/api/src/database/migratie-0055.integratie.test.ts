import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0055 from './migraties/0055-verslagconceptversie.js';
import type { Schema } from './schema.js';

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

describe('migratie 0055: verslagconcepten na herstel', () => {
  it('AUD-021: een bestaand concept begint bij 1 en opnieuw migreren behoudt het nummer en de inhoud', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0055.down(trx);
      await sql`insert into melding (id,meldingsdatum,team) values ('M-M0055','2027-01-11','standaard')`.execute(trx);
      await sql`insert into verslag (id,melding) values ('V-M0055','M-M0055')`.execute(trx);
      await sql`insert into verslagconcept (verslag,bijgewerkt,bijgewerkt_door) values ('V-M0055','2027-01-11T09:00:00Z','C-15')`.execute(
        trx,
      );
      await sql`insert into conceptonderwerp (verslag,letter,inhoud) values ('V-M0055','a','Synthetische tekst')`.execute(
        trx,
      );
      const lees = () =>
        trx
          .selectFrom('verslagconcept')
          .innerJoin('conceptonderwerp', 'conceptonderwerp.verslag', 'verslagconcept.verslag')
          .select(['conceptversie', 'inhoud'])
          .where('verslagconcept.verslag', '=', 'V-M0055')
          .executeTakeFirstOrThrow();
      await m0055.up(trx);
      expect(await lees()).toEqual({ conceptversie: 1, inhoud: 'Synthetische tekst' });
      await trx.updateTable('verslagconcept').set({ conceptversie: 7 }).where('verslag', '=', 'V-M0055').execute();
      await m0055.up(trx);
      expect(await lees()).toEqual({ conceptversie: 7, inhoud: 'Synthetische tekst' });
    });
  });
});
