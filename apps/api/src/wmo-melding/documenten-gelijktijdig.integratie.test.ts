import { createHash, randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Inhoudsopslag } from '../documentinhoud/application/inhoudsopslag.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { DocumentOpslag } from './adapters/database/document-opslag.js';
import { AlVrijgegeven, DocumentToevoegen, DocumentVrijgeven } from './application/documenten-consulent.js';
import type { PortaalLezer } from './application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from './application/melding-inzien.js';
import { PersoonlijkPlanIndienen } from './application/persoonlijk-plan.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { TESTBSN_A } from '../testhulp/bsn.testhulp.js';

// Gelijktijdig bij documenten (ADR-0033; T3 en T5 in docs/dreigingsmodel/verslag.md), tegen de echte
// database met de app-rol. Alleen postgres: de inhoud gaat naar een opslag in het geheugen.
// Deterministisch, zonder pg_sleep: de beheerrol houdt een transactie open (als eerste vrijgave, of als
// herverdelen); de test wacht tot pg_blocking_pids laat zien dat de use case daarop wacht, en commit dan.
// Elke test maakt een eigen melding; een achtervoegsel per run houdt de test herhaalbaar (LES-0011).
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const C15 = { id: id('C-15'), gemeente: vlietdorp, rollen: ['consulent'] };
const pdf = new TextEncoder().encode('%PDF-1.7 synthetische offerte voor een traplift');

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

/** De inhoud in het geheugen; de objectopslag zelf zit in documenten.integratie.test.ts. */
const inhoudsopslag: Inhoudsopslag = {
  bewaar: async (_gemeente, inhoud) => ({
    sleutel: randomUUID(),
    versie: 'v1',
    sha256: createHash('sha256').update(inhoud).digest('hex'),
    grootte: inhoud.byteLength,
  }),
  haal: async () => {
    throw new Error('niet nodig in deze test');
  },
};

let databases: GemeenteDatabases;
let vd: Kysely<Schema>;
let teller = 0;
const nu = () => new Date().toISOString();

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  vd = alsBeheerder();
  await vd
    .insertInto('team')
    .values({ id: id('team'), naam: 'Team gelijktijdig' })
    .execute();
});

afterAll(async () => {
  await vd?.destroy();
  await databases?.onModuleDestroy();
});

/** Een eigen melding van C-15, met één document dat nog niet is vrijgegeven. */
async function maakMelding(): Promise<{ melding: string; document: string }> {
  teller += 1;
  const melding = id(`M-${teller}`);
  const document = id(`DOC-${teller}`);
  await vd
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2026-11-13',
      toegewezen_aan: C15.id,
      team: id('team'),
      status: 'in behandeling',
    })
    .execute();
  await vd
    .insertInto('document')
    .values({
      id: document,
      melding,
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'traplift',
      mediatype: 'application/pdf',
      grootte: pdf.byteLength,
      sha256: createHash('sha256').update(pdf).digest('hex'),
      objectsleutel: randomUUID(),
      objectversie: 'v1',
      toegevoegd_door: C15.id,
      toegevoegd_op: nu(),
    })
    .execute();
  return { melding, document };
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

/**
 * De beheerrol doet `eerst` in een open transactie; dan start `tweede`. Pas als die op de eerste wacht,
 * commit de eerste. Geeft de uitkomst van `tweede`.
 */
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

const auditVan = (objectId: string) =>
  vd
    .selectFrom('audit')
    .select(['actor', 'handeling', 'objecttype'])
    .where('object_id', '=', objectId)
    .orderBy('id')
    .execute();

/**
 * Een persoon zonder BSN als cliënt van de melding; de BSN-zoekslag zit in de PortaalLezer hieronder.
 * Zo hoeft de test geen uniek BSN per run te verzinnen.
 */
async function maakCliënt(melding: string): Promise<string> {
  const herkomst = async () =>
    (await vd.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()).id;
  const { id: persoon } = await vd
    .insertInto('persoon')
    .values({ bsn: null, gegevens_herkomst: await herkomst() })
    .returning('id')
    .executeTakeFirstOrThrow();
  await vd
    .insertInto('betrokkenheid')
    .values({ melding, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: await herkomst() })
    .execute();
  return persoon;
}

/** De eerste toets, buiten de transactie: deze inwoner is de persoon, en die is cliënt. */
const portaalVoor = (persoon: string): PortaalLezer => ({
  persoonMetBsn: async () => persoon,
  rollenBij: async () => ['cliënt'],
  zaak: async () => undefined,
  meldingenAlsCliënt: async () => [],
});

const KEES = { id: id('u-kees'), gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };

const herverdeel = (melding: string) => async (trx: Transaction<Schema>) => {
  // Zoals herverdelen: een update op de toewijzing, nog niet gecommit.
  await trx
    .updateTable('melding')
    .set({ toegewezen_aan: id('C-99') })
    .where('id', '=', melding)
    .execute();
};

describe('documenten: gelijktijdig tegen postgres (ADR-0033)', () => {
  it('twee vrijgaven tegelijk: de tweede wacht op de lock en krijgt 409 met een auditregel; één vrijgave', async () => {
    const { melding, document } = await maakMelding();
    const vrijgeven = new DocumentVrijgeven(new DocumentOpslag(databases), nu);

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        // De eerste vrijgave: lock op de melding, dan de vrijgave.
        await trx.selectFrom('melding').select('id').where('id', '=', melding).forNoKeyUpdate().execute();
        await trx
          .insertInto('documentvrijgave')
          .values({ document, vrijgegeven_door: C15.id, tijdstip: nu() })
          .execute();
      },
      () => vrijgeven.vrijgeven(C15, melding, document),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(AlVrijgegeven);
    expect(await auditVan(document)).toEqual([
      { actor: C15.id, handeling: 'vrijgeven geweigerd', objecttype: 'document' },
    ]);
    const vrijgaven = await vd
      .selectFrom('documentvrijgave')
      .select('document')
      .where('document', '=', document)
      .execute();
    expect(vrijgaven).toHaveLength(1);
  });

  it('T5: herverdelen is nog open; vrijgeven door de vorige consulent wacht en krijgt daarna 404 met een auditregel', async () => {
    const { melding, document } = await maakMelding();
    const vrijgeven = new DocumentVrijgeven(new DocumentOpslag(databases), nu);

    const uitkomst = await terwijlDeEersteVasthoudt(herverdeel(melding), () =>
      vrijgeven.vrijgeven(C15, melding, document),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(MeldingNietGevonden);
    expect(await auditVan(melding)).toEqual([
      { actor: C15.id, handeling: 'vrijgeven geweigerd', objecttype: 'melding' },
    ]);
    const vrijgaven = await vd
      .selectFrom('documentvrijgave')
      .select('document')
      .where('document', '=', document)
      .execute();
    expect(vrijgaven).toEqual([]);
  });

  it('T5: herverdelen is nog open; toevoegen door de vorige consulent wacht en krijgt daarna 404 met een auditregel', async () => {
    const { melding } = await maakMelding();
    const toevoegen = new DocumentToevoegen(new DocumentOpslag(databases), inhoudsopslag, nu, () => id('DOC-nieuw'));

    const uitkomst = await terwijlDeEersteVasthoudt(herverdeel(melding), () =>
      toevoegen.toevoegen(C15, melding, {
        soort: 'offerte',
        herkomst: 'externe partij',
        onderwerp: 'traplift',
        inhoud: pdf,
      }),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(MeldingNietGevonden);
    expect(await auditVan(melding)).toEqual([
      { actor: C15.id, handeling: 'toevoegen geweigerd', objecttype: 'melding' },
    ]);
    const documenten = await vd.selectFrom('document').select('id').where('melding', '=', melding).execute();
    expect(documenten).toHaveLength(1);
  });

  it('persoonlijk plan: een andere schrijver houdt de lock vast; het plan wacht en wordt daarna opgeslagen', async () => {
    const { melding } = await maakMelding();
    const persoon = await maakCliënt(melding);
    const plan = new PersoonlijkPlanIndienen(
      portaalVoor(persoon),
      new DocumentOpslag(databases),
      inhoudsopslag,
      nu,
      () => id('PLAN-1'),
    );

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await trx.selectFrom('melding').select('id').where('id', '=', melding).forNoKeyUpdate().execute();
      },
      () => plan.indienen(KEES, melding, pdf),
    );

    expect(uitkomst.status).toBe('fulfilled');
    expect(await auditVan(id('PLAN-1'))).toEqual([{ actor: persoon, handeling: 'toevoegen', objecttype: 'document' }]);
  });

  it('persoonlijk plan: de cliënt verdwijnt onder de lock; het plan wacht en krijgt daarna 404 met een auditregel', async () => {
    const { melding } = await maakMelding();
    const persoon = await maakCliënt(melding);
    const plan = new PersoonlijkPlanIndienen(
      portaalVoor(persoon),
      new DocumentOpslag(databases),
      inhoudsopslag,
      nu,
      () => id('PLAN-2'),
    );

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await trx.selectFrom('melding').select('id').where('id', '=', melding).forNoKeyUpdate().execute();
        await trx.deleteFrom('betrokkenheid').where('melding', '=', melding).where('persoon', '=', persoon).execute();
      },
      () => plan.indienen(KEES, melding, pdf),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(MeldingNietGevonden);
    expect(await auditVan(melding)).toEqual([
      { actor: persoon, handeling: 'toevoegen geweigerd', objecttype: 'melding' },
    ]);
    const plannen = await vd
      .selectFrom('document')
      .select('id')
      .where('melding', '=', melding)
      .where('soort', '=', 'persoonlijk plan')
      .execute();
    expect(plannen).toEqual([]);
  });
});
