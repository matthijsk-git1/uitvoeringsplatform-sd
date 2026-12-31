import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0025 from './migraties/0025-bericht-bij-het-verslag.js';
import * as m0030 from './migraties/0030-bericht-bij-de-aanvraag.js';
import * as m0031 from './migraties/0031-bericht-beschikking.js';
import type { Schema } from './schema.js';

// Migratie 0025 (ADR-0031 en ADR-0028, aanvullingen 2026-12-06): een bericht `verslag` dat naar een verstrekte versie
// verwijst. De database is al gemigreerd. De test werkt in één transactie als beheerrol, zet waar nodig de stand van
// vóór 0025 terug (down), en aan het eind gaat de hele transactie terug. Zo blijft de gedeelde database zoals hij was
// (LES-0011). Personen, meldingen, verslagen en berichten van deze test staan alleen binnen die transactie.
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

/**
 * Terug naar de stand van 0025, binnen de transactie: 0025 kent de soorten van latere migraties niet, en up zet een
 * check die elke bestaande rij toetst. Berichten van een latere soort (van andere tests in dezelfde database,
 * LES-0011) gaan daarom eerst weg, met hun verzendingen; de transactie gaat aan het eind terug.
 */
async function terugNaar0025(trx: Transaction<Schema>): Promise<void> {
  await sql`delete from kennisgevingverzending where bericht in (select id from bericht
    where soort in ('ontvangstbevestiging aanvraag', 'beschikking', 'aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd'))`.execute(
    trx,
  );
  await sql`delete from bericht
    where soort in ('ontvangstbevestiging aanvraag', 'beschikking', 'aanvraag ingetrokken', 'reactie gevraagd', 'aanvulling gevraagd')`.execute(
    trx,
  );
  await m0031.down(trx);
  await m0030.down(trx);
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
    .values({ id: melding, meldingsdatum: '2026-11-20', team: team.id, toegewezen_aan: null })
    .execute();
  return persoon.id;
}

/** Een verslag met versie 1 bij de melding, verstrekt aan de persoon; geeft het ID van het verslag. */
async function verslagMetVersie(trx: Transaction<Schema>, melding: string, persoon: string): Promise<string> {
  const verslag = `V-0025-${run}`;
  await trx.insertInto('verslag').values({ id: verslag, melding }).execute();
  await trx
    .insertInto('verslagversie')
    .values({
      verslag,
      versie: 1,
      verstrekt_op: '2027-01-12T10:00:00Z',
      verstrekt_aan: persoon,
      verstrekt_door: 'C-15',
    })
    .execute();
  return verslag;
}

describe('migratie 0025: een bericht bij een verstrekte versie van het verslag', () => {
  it('een bericht verslag verwijst naar een versie die bestaat, en hoogstens één bericht per versie', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const melding = `M-0025-${run}`;
      const persoon = await persoonEnMelding(trx, melding);
      const verslag = await verslagMetVersie(trx, melding, persoon);
      const bericht = (soort: string, m: string | null, v: string | null, versie: number | null) =>
        probeer(trx, () =>
          sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, verslag, versie)
              values (${`B-${randomUUID()}`}, ${persoon}, ${m}, ${soort}, '{}'::jsonb, now(), ${v}, ${versie})`.execute(
            trx,
          ),
        );

      expect(await bericht('verslag', melding, verslag, 1)).toBeUndefined();
      // Hoogstens één bericht per versie (de unieke index).
      await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, verslag, versie)
          values (${`B-${randomUUID()}`}, ${persoon}, ${melding}, 'verslag', '{}'::jsonb, now(), ${verslag}, 1)`.execute(
        trx,
      );
      expect(String(await bericht('verslag', melding, verslag, 1))).toMatch(/bericht_een_per_versie/);
      // Een versie die niet bestaat (de foreign key).
      expect(String(await bericht('verslag', melding, verslag, 2))).toMatch(/bericht_versie_fk/);
      // Bij soort verslag: verslag, versie en melding verplicht; bij een andere soort leeg.
      expect(String(await bericht('verslag', melding, null, null))).toMatch(/bericht_verslag_bij_soort/);
      expect(String(await bericht('verslag', null, verslag, 1))).toMatch(/bericht_verslag_bij_soort/);
      expect(String(await bericht('voorkeur opnieuw instellen', null, verslag, 1))).toMatch(
        /bericht_verslag_bij_soort/,
      );
      expect(await bericht('voorkeur opnieuw instellen', null, null, null)).toBeUndefined();
      expect(String(await bericht('iets anders', melding, null, null))).toMatch(/bericht_soort_geldig/);
    });
  });

  it('de rol van de kennisgever leest de versie, niet het verslag', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const recht = async (kolom: string) =>
        (
          await sql<{ mag: boolean }>`
            select has_column_privilege('kennisgever_vlietdorp', 'bericht', ${kolom}, 'SELECT') as mag`.execute(trx)
        ).rows[0]?.mag;
      expect(await recht('versie')).toBe(true);
      expect(await recht('verslag')).toBe(false);
      expect(await recht('inhoud')).toBe(false);
    });
  });

  it('up mag twee keer (na een herstel uit een back-up van na 0025); down en weer up', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await terugNaar0025(trx);
      await m0025.up(trx);
      await m0025.up(trx);
      await m0025.down(trx);
      await m0025.down(trx);
      await m0025.up(trx);
      const melding = `M-0025-${run}`;
      const persoon = await persoonEnMelding(trx, melding);
      const verslag = await verslagMetVersie(trx, melding, persoon);
      await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, verslag, versie)
          values (${`B-0025-${run}`}, ${persoon}, ${melding}, 'verslag', '{}'::jsonb, now(), ${verslag}, 1)`.execute(
        trx,
      );
      const rij = await trx
        .selectFrom('bericht')
        .select(['verslag', 'versie'])
        .where('id', '=', `B-0025-${run}`)
        .executeTakeFirst();
      expect(rij).toEqual({ verslag, versie: 1 });
    });
  });

  it('down en weer up met een bestaand bericht verslag: up vult de verwijzing uit de inhoud', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const melding = `M-0025-${run}`;
      const persoon = await persoonEnMelding(trx, melding);
      const verslag = await verslagMetVersie(trx, melding, persoon);
      await sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, verslag, versie)
          values (${`B-0025-${run}`}, ${persoon}, ${melding}, 'verslag',
            ${JSON.stringify({ verslag, versie: 1, verstrektOp: '2027-01-12T10:00:00Z' })}::jsonb, now(), ${verslag}, 1)`.execute(
        trx,
      );

      await terugNaar0025(trx);
      await m0025.down(trx);
      await m0025.up(trx);

      const rij = await trx
        .selectFrom('bericht')
        .select(['verslag', 'versie'])
        .where('id', '=', `B-0025-${run}`)
        .executeTakeFirst();
      expect(rij).toEqual({ verslag, versie: 1 });
    });
  });
});
