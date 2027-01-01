import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0031 from './migraties/0031-bericht-beschikking.js';
import type { Schema } from './schema.js';

// Migratie 0031 (R-030, R-021; ADR-0031, aanvulling 2026-12-10): een bericht `beschikking` met de laatste dag van de
// bezwaartermijn. De database is al gemigreerd; alles in één transactie als beheerrol, die altijd teruggaat
// (LES-0011). Synthetische ID's.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-0031-${run}`;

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

/** Een persoon zonder BSN en een melding, alleen binnen de transactie. Geeft het ID van de persoon. */
async function persoonEnMelding(trx: Transaction<Schema>, melding: string): Promise<string> {
  const herkomst = await trx
    .insertInto('herkomst')
    .values({ soort: 'invoer' })
    .returning('id')
    .executeTakeFirstOrThrow();
  const persoon = await trx
    .insertInto('persoon')
    .values({
      bsn: null,
      bsn_herkomst: null,
      voornamen: null,
      achternaam: null,
      geboortedatum: null,
      straat: null,
      huisnummer: null,
      postcode: null,
      woonplaats: null,
      gegevens_herkomst: herkomst.id,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  const team = await trx.selectFrom('team').select('id').executeTakeFirstOrThrow();
  await trx
    .insertInto('melding')
    .values({ id: melding, meldingsdatum: '2027-01-11', team: team.id, toegewezen_aan: null })
    .execute();
  return persoon.id;
}

const INHOUD = JSON.stringify({ bezwaarTot: '2027-03-30' });

describe('migratie 0031: de beschikking als bericht', () => {
  it('het bericht heeft de laatste dag van de bezwaartermijn en een melding; een andere soort heeft die datum niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const melding = id('M');
      const persoon = await persoonEnMelding(trx, melding);
      const bericht = (
        soort: string,
        m: string | null,
        bezwaarTot: string | null,
        beslissingTot: string | null = null,
      ) =>
        probeer(trx, () =>
          sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot, beslissing_tot)
              values (${`B-${randomUUID()}`}, ${persoon}, ${m}, ${soort}, ${INHOUD}::jsonb, now(), ${bezwaarTot},
                ${beslissingTot})`.execute(trx),
        );

      expect(await bericht('beschikking', melding, '2027-03-30')).toBeUndefined();
      expect(String(await bericht('beschikking', melding, null))).toMatch(/bericht_bezwaar_bij_soort/);
      expect(String(await bericht('beschikking', null, '2027-03-30'))).toMatch(/bericht_bezwaar_bij_soort/);
      expect(String(await bericht('voorkeur opnieuw instellen', null, '2027-03-30'))).toMatch(
        /bericht_bezwaar_bij_soort/,
      );
      expect(String(await bericht('ontvangstbevestiging aanvraag', melding, '2027-03-30', '2027-02-22'))).toMatch(
        /bericht_bezwaar_bij_soort/,
      );
      expect(await bericht('ontvangstbevestiging aanvraag', melding, null, '2027-02-22')).toBeUndefined();
      expect(String(await bericht('brief', melding, null))).toMatch(/bericht_soort_geldig/);
      // De check van 0030 geldt ook voor deze soort: geen einde van de beslistermijn.
      expect(String(await bericht('beschikking', melding, '2027-03-30', '2027-02-22'))).toMatch(
        /bericht_beslissing_bij_soort/,
      );
    });
  });

  it('hoogstens één beschikking als bericht per melding', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const melding = id('M');
      const persoon = await persoonEnMelding(trx, melding);
      const voegToe = () =>
        probeer(trx, async () => {
          await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot)
              values (${`B-${randomUUID()}`}, ${persoon}, ${melding}, 'beschikking', ${INHOUD}::jsonb, now(),
                '2027-03-30')`.execute(trx);
          await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot)
              values (${`B-${randomUUID()}`}, ${persoon}, ${melding}, 'beschikking', ${INHOUD}::jsonb, now(),
                '2027-03-30')`.execute(trx);
        });

      expect(String(await voegToe())).toMatch(/bericht_beschikking_per_melding/);
    });
  });

  it('de rol van de kennisgever leest de laatste dag van de bezwaartermijn, niet de inhoud of de melding', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const recht = async (kolom: string) =>
        (
          await sql<{ mag: boolean }>`
            select has_column_privilege('kennisgever_vlietdorp', 'bericht', ${kolom}, 'SELECT') as mag`.execute(trx)
        ).rows[0]?.mag;
      expect(await recht('bezwaar_tot')).toBe(true);
      expect(await recht('soort')).toBe(true);
      expect(await recht('inhoud')).toBe(false);
      expect(await recht('melding')).toBe(false);
    });
  });

  it('up mag twee keer; down en weer up met een bestaand bericht: up vult de datum uit de inhoud (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // De soort van migratie 0061 kent 0031 niet.
      await sql`delete from kennisgevingverzending where bericht in
        (select id from bericht where soort in ('aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd'))`.execute(
        trx,
      );
      await sql`delete from bericht where soort in ('aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd')`.execute(
        trx,
      );
      await m0031.up(trx);
      await m0031.up(trx);
      const melding = id('M');
      const persoon = await persoonEnMelding(trx, melding);
      await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, bezwaar_tot)
          values (${id('B')}, ${persoon}, ${melding}, 'beschikking', ${INHOUD}::jsonb, now(), '2027-03-30')`.execute(
        trx,
      );

      await m0031.down(trx);
      await m0031.down(trx);
      await m0031.up(trx);

      const rij = await trx.selectFrom('bericht').select('bezwaar_tot').where('id', '=', id('B')).executeTakeFirst();
      expect(rij).toEqual({ bezwaar_tot: '2027-03-30' });
    });
  });
});
