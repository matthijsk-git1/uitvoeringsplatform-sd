import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0024 from './migraties/0024-kennisgeving-soort-en-datums.js';
import type { Schema } from './schema.js';

// Migratie 0024 (besluit 15, optie b; ADR-0031, aanvulling 2026-12-05): de soort en twee datums van een bericht voor
// de kennisgeving. De database is al gemigreerd. De test zet daarom in één transactie als beheerrol de stand van vóór
// 0024 terug (down), en aan het eind gaat de hele transactie terug. Zo blijft de gedeelde database zoals hij was
// (LES-0011). Personen, meldingen en berichten van deze test staan alleen binnen die transactie.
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

/** Een ontvangstbevestiging zoals vóór 0024: zonder de kolommen, met de datums alleen in de inhoud. */
const oudeBevestiging = (trx: Transaction<Schema>, id: string, persoon: string, melding: string, inhoud: object) =>
  sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op)
      values (${id}, ${persoon}, ${melding}, 'ontvangstbevestiging', ${JSON.stringify(inhoud)}::jsonb,
        '2026-11-20T13:00:00Z')`.execute(trx);

const datums = (trx: Transaction<Schema>, id: string) =>
  trx.selectFrom('bericht').select(['onderzoek_tot', 'plan_tot']).where('id', '=', id).executeTakeFirst();

const INHOUD = { onderzoek: { einddatum: '2027-01-04' }, persoonlijkPlan: { totEnMet: '2026-11-27' } };

describe('migratie 0024: soort en datums van een bericht voor de kennisgeving', () => {
  it('vult de datums van een bestaande ontvangstbevestiging uit de inhoud', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0024.down(trx);
      const persoon = await persoonEnMelding(trx, `M-0024-${run}`);
      await oudeBevestiging(trx, `B-0024-${run}`, persoon, `M-0024-${run}`, INHOUD);

      await m0024.up(trx);

      expect(await datums(trx, `B-0024-${run}`)).toEqual({ onderzoek_tot: '2027-01-04', plan_tot: '2026-11-27' });
    });
  });

  it('een bericht voorkeur opnieuw instellen heeft geen datums; een ontvangstbevestiging zonder datums kan niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const persoon = await persoonEnMelding(trx, `M-0024-${run}`);
      const bericht = (soort: string, melding: string | null, onderzoek: string | null, plan: string | null) =>
        probeer(trx, () =>
          sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op, onderzoek_tot, plan_tot)
              values (${`B-${randomUUID()}`}, ${persoon}, ${melding}, ${soort}, '{}'::jsonb, now(),
                ${onderzoek}::date, ${plan}::date)`.execute(trx),
        );

      expect(await bericht('voorkeur opnieuw instellen', null, null, null)).toBeUndefined();
      expect(await bericht('ontvangstbevestiging', `M-0024-${run}`, '2027-01-04', '2026-11-27')).toBeUndefined();
      expect(String(await bericht('ontvangstbevestiging', `M-0024-${run}`, null, null))).toMatch(
        /bericht_datums_bij_soort/,
      );
      expect(String(await bericht('ontvangstbevestiging', `M-0024-${run}`, '2027-01-04', null))).toMatch(
        /bericht_datums_bij_soort/,
      );
      expect(String(await bericht('voorkeur opnieuw instellen', null, '2027-01-04', '2026-11-27'))).toMatch(
        /bericht_datums_bij_soort/,
      );
    });
  });

  it('een ontvangstbevestiging zonder datums in de inhoud: up weigert met een melding zonder het ID', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0024.down(trx);
      const persoon = await persoonEnMelding(trx, `M-0024-${run}`);
      await oudeBevestiging(trx, `B-0024-${run}`, persoon, `M-0024-${run}`, { regel: 'R-008' });

      const weigering = await probeer(trx, () => m0024.up(trx));

      expect(String(weigering)).toMatch(/1 ontvangstbevestiging\(en\) zonder het einde van het onderzoek/);
      expect(String(weigering)).not.toContain(run);
    });
  });

  it('up mag twee keer (na een herstel uit een back-up van na 0024); down en weer up', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0024.up(trx);
      await m0024.up(trx);
      await m0024.down(trx);
      await m0024.down(trx);
      const persoon = await persoonEnMelding(trx, `M-0024-${run}`);
      await oudeBevestiging(trx, `B-0024-${run}`, persoon, `M-0024-${run}`, INHOUD);
      await m0024.up(trx);

      expect(await datums(trx, `B-0024-${run}`)).toEqual({ onderzoek_tot: '2027-01-04', plan_tot: '2026-11-27' });
    });
  });
});
