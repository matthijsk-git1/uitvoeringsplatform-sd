import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { STANDAARDTEAM } from '../database/migraties/0004-team.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { TaakOpslag } from './adapters/database/taak-opslag.js';
import { MeldingNietGevonden } from './application/melding-inzien.js';
import { OverdrachtAfhandelen, TaakAlAfgehandeld } from './application/overdracht-afhandelen.js';

// Een taak overdracht afhandelen terwijl een andere transactie de melding vasthoudt (ADR-0033, LES-0015), tegen de
// echte database met de app-rol. Deterministisch, zonder pg_sleep: de beheerrol houdt een transactie open (een eerste
// afhandeling, of herverdelen); de test wacht tot pg_blocking_pids laat zien dat de use case daarop wacht, en commit
// dan. Elke test maakt een eigen melding; een achtervoegsel per run houdt de test herhaalbaar (LES-0011).
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const C15 = { id: id('C-15'), gemeente: vlietdorp, rollen: ['consulent'] };

function alsBeheerder(): Kysely<Schema> {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
}

let databases: GemeenteDatabases;
let vd: Kysely<Schema>;
let teller = 0;

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  vd = alsBeheerder();
});

afterAll(async () => {
  await vd?.destroy();
  await databases?.onModuleDestroy();
});

/** Een eigen melding van C-15 met een open overdracht. */
async function maakMelding(): Promise<{ melding: string; taak: string }> {
  teller += 1;
  const melding = id(`M-${teller}`);
  await vd
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2026-11-13',
      toegewezen_aan: C15.id,
      team: STANDAARDTEAM,
      status: 'in behandeling',
    })
    .execute();
  const { id: taak } = await vd
    .insertInto('taak')
    .values({ soort: 'overdracht', melding })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { melding, taak };
}

/** Wacht tot een andere backend op `pid` wacht. Na vijf seconden: de tweede wacht niet, dus geen lock. */
async function wachtTotGeblokkeerd(pid: number): Promise<void> {
  const tot = Date.now() + 5_000;
  while (Date.now() < tot) {
    const { rows } = await sql<{ aantal: number }>`
      select count(*)::int as aantal from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))
    `.execute(vd);
    if ((rows[0]?.aantal ?? 0) > 0) return;
    await new Promise((klaar) => setTimeout(klaar, 20));
  }
  throw new Error('De tweede transactie wacht niet op de eerste');
}

/** De beheerrol doet `eerst` in een open transactie; pas als `tweede` daarop wacht, commit de eerste. */
async function terwijlDeEersteVasthoudt<T>(
  eerst: (trx: Transaction<Schema>) => Promise<void>,
  tweede: () => Promise<T>,
): Promise<PromiseSettledResult<T>> {
  let uitkomst: Promise<PromiseSettledResult<T>> | undefined;
  await vd.transaction().execute(async (trx) => {
    await eerst(trx);
    const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(trx);
    const pid = rows[0]?.pid;
    if (pid === undefined) throw new Error('Geen pid');
    uitkomst = tweede().then(
      (value): PromiseSettledResult<T> => ({ status: 'fulfilled', value }),
      (reason: unknown): PromiseSettledResult<T> => ({ status: 'rejected', reason }),
    );
    await wachtTotGeblokkeerd(pid);
  });
  if (uitkomst === undefined) throw new Error('De tweede is niet gestart');
  return uitkomst;
}

const weigering = <T>(u: PromiseSettledResult<T>): unknown => (u.status === 'rejected' ? u.reason : undefined);
const vergrendel = (trx: Transaction<Schema>, melding: string) =>
  trx.selectFrom('melding').select('id').where('id', '=', melding).forNoKeyUpdate().execute();

describe('een taak overdracht afhandelen, tegelijk met een andere transactie (ADR-0033)', () => {
  const afhandelen = () => new OverdrachtAfhandelen(new TaakOpslag(databases), () => new Date().toISOString());

  it('tegelijk met een eerste afhandeling: de tweede wacht, ziet de eerste en geeft 409 met een auditregel', async () => {
    const { melding, taak } = await maakMelding();

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('taakafhandeling')
          .values({ taak, afgehandeld_door: C15.id, tijdstip: new Date().toISOString() })
          .execute();
      },
      () => afhandelen().handelAf(C15, melding, taak),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(TaakAlAfgehandeld);
    const audit = await vd
      .selectFrom('audit')
      .select(['handeling', 'objecttype'])
      .where('object_id', '=', taak)
      .execute();
    expect(audit).toEqual([{ handeling: 'taak afhandelen geweigerd', objecttype: 'taak' }]);
  });

  it('tegelijk met herverdelen naar een ander: de tweede wacht, ziet de nieuwe toewijzing en geeft 404', async () => {
    const { melding, taak } = await maakMelding();

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .updateTable('melding')
          .set({ toegewezen_aan: id('C-20') })
          .where('id', '=', melding)
          .execute();
      },
      () => afhandelen().handelAf(C15, melding, taak),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(MeldingNietGevonden);
    const afgehandeld = await vd.selectFrom('taakafhandeling').select('taak').where('taak', '=', taak).execute();
    expect(afgehandeld).toEqual([]);
  });
});
