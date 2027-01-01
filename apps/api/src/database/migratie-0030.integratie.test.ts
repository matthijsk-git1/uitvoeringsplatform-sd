import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0030 from './migraties/0030-bericht-bij-de-aanvraag.js';
import * as m0031 from './migraties/0031-bericht-beschikking.js';
import type { Schema } from './schema.js';

// Migratie 0030 (R-025, R-021; ADR-0031, aanvulling 2026-12-10): een bericht `ontvangstbevestiging aanvraag` met het
// einde van de beslistermijn. De database is al gemigreerd; alles in één transactie als beheerrol, die altijd
// teruggaat (LES-0011). Synthetische ID's.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-0030-${run}`;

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

const INHOUD = JSON.stringify({ beslistermijn: { einddatum: '2027-02-22' } });

describe('migratie 0030: de ontvangstbevestiging van een aanvraag als bericht', () => {
  it('het bericht heeft het einde van de beslistermijn en een melding; een andere soort heeft die datum niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const melding = id('M');
      const persoon = await persoonEnMelding(trx, melding);
      const bericht = (soort: string, m: string | null, beslissingTot: string | null) =>
        probeer(trx, () =>
          sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, beslissing_tot)
              values (${`B-${randomUUID()}`}, ${persoon}, ${m}, ${soort}, ${INHOUD}::jsonb, now(), ${beslissingTot})`.execute(
            trx,
          ),
        );

      expect(await bericht('ontvangstbevestiging aanvraag', melding, '2027-02-22')).toBeUndefined();
      expect(String(await bericht('ontvangstbevestiging aanvraag', melding, null))).toMatch(
        /bericht_beslissing_bij_soort/,
      );
      expect(String(await bericht('ontvangstbevestiging aanvraag', null, '2027-02-22'))).toMatch(
        /bericht_beslissing_bij_soort/,
      );
      expect(String(await bericht('voorkeur opnieuw instellen', null, '2027-02-22'))).toMatch(
        /bericht_beslissing_bij_soort/,
      );
      expect(await bericht('voorkeur opnieuw instellen', null, null)).toBeUndefined();
      expect(String(await bericht('brief', melding, null))).toMatch(/bericht_soort_geldig/);
      // De checks van 0024 en 0025 gelden ook voor deze soort: geen datums van de melding, geen verslag.
      expect(
        String(
          await probeer(trx, () =>
            sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, beslissing_tot, onderzoek_tot,
                  plan_tot)
                values (${`B-${randomUUID()}`}, ${persoon}, ${melding}, 'ontvangstbevestiging aanvraag',
                  ${INHOUD}::jsonb, now(), '2027-02-22', '2027-02-22', '2027-01-18')`.execute(trx),
          ),
        ),
      ).toMatch(/bericht_datums_bij_soort/);
    });
  });

  it('de rol van de kennisgever leest het einde van de beslistermijn, niet de inhoud of de melding', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const recht = async (kolom: string) =>
        (
          await sql<{ mag: boolean }>`
            select has_column_privilege('kennisgever_vlietdorp', 'bericht', ${kolom}, 'SELECT') as mag`.execute(trx)
        ).rows[0]?.mag;
      expect(await recht('beslissing_tot')).toBe(true);
      expect(await recht('soort')).toBe(true);
      expect(await recht('inhoud')).toBe(false);
      expect(await recht('melding')).toBe(false);
    });
  });

  it('up mag twee keer; down en weer up met een bestaand bericht: up vult de datum uit de inhoud (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Terug naar de stand van 0030: 0030 kent de soort van 0031 niet, en up zet een check die elke bestaande rij
      // toetst. Beschikkingen van andere tests in dezelfde database (LES-0011) gaan daarom eerst weg; de transactie
      // gaat aan het eind terug.
      await sql`delete from kennisgevingverzending where bericht in
        (select id from bericht where soort in ('beschikking', 'aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd'))`.execute(
        trx,
      );
      await sql`delete from bericht where soort in ('beschikking', 'aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd')`.execute(
        trx,
      );
      await m0031.down(trx);
      await m0030.up(trx);
      await m0030.up(trx);
      const melding = id('M');
      const persoon = await persoonEnMelding(trx, melding);
      await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, beslissing_tot)
          values (${id('B')}, ${persoon}, ${melding}, 'ontvangstbevestiging aanvraag', ${INHOUD}::jsonb, now(),
            '2027-02-22')`.execute(trx);

      await m0030.down(trx);
      await m0030.down(trx);
      await m0030.up(trx);

      const rij = await trx.selectFrom('bericht').select('beslissing_tot').where('id', '=', id('B')).executeTakeFirst();
      expect(rij).toEqual({ beslissing_tot: '2027-02-22' });
    });
  });
});
