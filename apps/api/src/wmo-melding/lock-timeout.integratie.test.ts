import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { VerdeelOpslag } from './adapters/database/verdeel-opslag.js';
import { VerslagOpslag } from './adapters/database/verslag-opslag.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { MeldingHerverdelen } from './application/melding-herverdelen.js';
import type { Medewerker } from './application/poorten.js';
import { ConceptBijwerken } from './application/verslag-opstellen.js';
import { VerslagVerstrekken } from './application/verslag-verstrekken.js';

// ADR-0033, aanvulling 2026-11-14, tegen een echte postgres: een lock_timeout via de pool. De app-rol krijgt een
// korte timeout (DB_LOCK_TIMEOUT_MS=200), de beheerrol de standaard. Transactie A (de beheerrol) neemt de lock en
// blijft open tot B klaar is. B (een use case met de echte adapter, als app-rol) wacht, krijgt na ongeveer 200 ms
// `MeldingBezet`, schrijft één auditregel `... bezet` en verder niets. Geen pg_sleep in de code onder test: A
// wacht op een belofte. Eén geval met de rij-lock op de melding (verstrekken) en één met de team-lock
// (herverdelen). Geen Keycloak nodig. ID's uniek per run (LES-0011); alle gegevens synthetisch.

const LOCK_TIMEOUT_MS = 200;
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-LT-${run}`;
const C1: Medewerker = { id: id('C-een'), gemeente: vlietdorp, rollen: ['consulent'] };
const C2 = id('C-twee');
const TL: Medewerker = { id: id('TL'), gemeente: vlietdorp, rollen: ['teamleider'] };
const TEAM = id('team');
const NU = '2026-11-14T10:00:00.000Z';

let databases: GemeenteDatabases;
let db: Kysely<Schema>;

beforeAll(async () => {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  // De pools lezen DB_LOCK_TIMEOUT_MS bij het maken (maakPool); daarna weer zoals het was.
  const vorige = process.env['DB_LOCK_TIMEOUT_MS'];
  process.env['DB_LOCK_TIMEOUT_MS'] = String(LOCK_TIMEOUT_MS);
  try {
    databases = new GemeenteDatabases(configuratie);
  } finally {
    if (vorige === undefined) delete process.env['DB_LOCK_TIMEOUT_MS'];
    else process.env['DB_LOCK_TIMEOUT_MS'] = vorige;
  }
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
  // Teams zet de beheerrol klaar; de app-rol mag ze alleen lezen.
  await db.insertInto('team').values({ id: TEAM, naam: 'Synthetisch team lock_timeout' }).execute();
  await db
    .insertInto('teamlid')
    .values([
      { team: TEAM, medewerker: TL.id, rol: 'teamleider' },
      { team: TEAM, medewerker: C1.id, rol: 'consulent' },
      { team: TEAM, medewerker: C2, rol: 'consulent' },
    ])
    .execute();
});

afterAll(async () => {
  await databases?.onModuleDestroy();
  await db?.destroy();
});

/** Een eigen melding in het team, toegewezen aan C1, met een cliënt zonder BSN die instemt met het portaal. */
async function nieuweMelding(): Promise<string> {
  const melding = `M-LT-${randomUUID()}`;
  const herkomst = (
    await db.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()
  ).id;
  const persoon = (
    await db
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
        gegevens_herkomst: herkomst,
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  await db
    .insertInto('melding')
    .values({ id: melding, meldingsdatum: '2026-11-02', toegewezen_aan: C1.id, status: 'in behandeling', team: TEAM })
    .execute();
  await db
    .insertInto('betrokkenheid')
    .values({ melding, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst })
    .execute();
  await db
    .insertInto('instemming_portaal')
    .values({ persoon, tijdstip: '2026-11-02T09:00:00.000Z', herkomst: 'melden in het portaal' })
    .execute();
  return melding;
}

/**
 * Transactie A van de beheerrol: neemt een lock en blijft open tot `ga()`. Geen pg_sleep: A wacht op een
 * belofte. `klaar` komt vrij als A gecommit is.
 */
async function houdVast(lock: (trx: Kysely<Schema>) => Promise<unknown>) {
  let vast = (): void => undefined;
  let ga = (): void => undefined;
  const isVast = new Promise<void>((los) => {
    vast = los;
  });
  const poort = new Promise<void>((los) => {
    ga = los;
  });
  const klaar = db.transaction().execute(async (trx) => {
    await lock(trx);
    vast();
    await poort;
  });
  await isVast;
  return { ga, klaar };
}

/** Laat B lopen terwijl A de lock vasthoudt; A gaat pas door als B klaar is, ook als de test faalt. */
async function terwijlVast(a: { ga: () => void; klaar: Promise<void> }, b: () => Promise<unknown>) {
  const start = performance.now();
  try {
    const fout = await b().then(
      () => undefined,
      (f: unknown) => f,
    );
    return { fout, duur: performance.now() - start };
  } finally {
    a.ga();
    await a.klaar;
  }
}

const auditVan = (actor: string, object: string) =>
  db
    .selectFrom('audit')
    .select(['handeling', 'objecttype', 'actortype', 'doel'])
    .where('actor', '=', actor)
    .where('object_id', '=', object)
    .orderBy('id')
    .execute();

describe('lock_timeout tegen postgres (ADR-0033, aanvulling 2026-11-14)', () => {
  it('de app-rol heeft lock_timeout=200ms, de beheerrol de standaard van 5 seconden', async () => {
    const app = await sql<{ lock_timeout: string }>`show lock_timeout`.execute(databases.voor(vlietdorp));
    const beheerrol = await sql<{ lock_timeout: string }>`show lock_timeout`.execute(db);
    expect(app.rows[0]?.lock_timeout).toBe('200ms');
    expect(beheerrol.rows[0]?.lock_timeout).toBe('5s');
  });

  it('rij-lock: verstrekken terwijl A de melding vasthoudt: MeldingBezet, één auditregel, geen versie', async () => {
    const opslag = new VerslagOpslag(databases);
    const melding = await nieuweMelding();
    const { verslag } = await new ConceptBijwerken(
      opslag,
      () => NU,
      () => `V-LT-${randomUUID()}`,
    ).bijwerken(
      C1,
      melding,
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
        letter,
        inhoud: `Synthetisch: onderwerp ${letter}`,
        herkomst: 'gesprek',
      })),
      null,
    );
    if (verslag === null) throw new Error('geen verslag');

    const a = await houdVast((trx) =>
      trx.selectFrom('melding').select('id').where('id', '=', melding).forNoKeyUpdate().execute(),
    );
    const { fout, duur } = await terwijlVast(a, () =>
      new VerslagVerstrekken(opslag, () => NU).verstrekken(C1, melding, NU),
    );

    expect(fout).toBeInstanceOf(MeldingBezet);
    // B wachtte echt op de lock, tot de timeout.
    expect(duur).toBeGreaterThanOrEqual(LOCK_TIMEOUT_MS - 20);
    const versies = await db.selectFrom('verslagversie').select('versie').where('verslag', '=', verslag).execute();
    expect(versies).toEqual([]);
    expect(await auditVan(C1.id, verslag)).toEqual([
      { handeling: 'verslag bijwerken', objecttype: 'verslag', actortype: 'medewerker', doel: 'onderzoek' },
    ]);
    expect(await auditVan(C1.id, melding)).toEqual([
      { handeling: 'verstrekken bezet', objecttype: 'melding', actortype: 'medewerker', doel: 'onderzoek' },
    ]);
  });

  it('team-lock: herverdelen terwijl A het team vasthoudt: MeldingBezet, één auditregel, niets gewijzigd', async () => {
    const melding = await nieuweMelding();

    const a = await houdVast((trx) =>
      sql`select pg_advisory_xact_lock(hashtextextended(${`verdelen:${TEAM}`}, 0))`.execute(trx),
    );
    const { fout, duur } = await terwijlVast(a, () =>
      new MeldingHerverdelen(new VerdeelOpslag(databases), () => NU).herverdeel(TL, melding, {
        van: C1.id,
        naar: C2,
        reden: 'te hoge belasting',
      }),
    );

    expect(fout).toBeInstanceOf(MeldingBezet);
    expect(duur).toBeGreaterThanOrEqual(LOCK_TIMEOUT_MS - 20);
    const nu = await db.selectFrom('melding').select('toegewezen_aan').where('id', '=', melding).executeTakeFirst();
    expect(nu?.toegewezen_aan).toBe(C1.id);
    expect(await db.selectFrom('toewijzing').select('id').where('melding', '=', melding).execute()).toEqual([]);
    expect(await db.selectFrom('taak').select('id').where('melding', '=', melding).execute()).toEqual([]);
    expect(await auditVan(TL.id, melding)).toEqual([
      { handeling: 'herverdelen bezet', objecttype: 'melding', actortype: 'medewerker', doel: 'werk verdelen' },
    ]);
  });

  it('zonder lock van een ander: herverdelen lukt gewoon, met de korte timeout', async () => {
    const melding = await nieuweMelding();

    await new MeldingHerverdelen(new VerdeelOpslag(databases), () => NU).herverdeel(TL, melding, {
      van: C1.id,
      naar: C2,
      reden: 'te hoge belasting',
    });

    expect((await auditVan(TL.id, melding)).map((r) => r.handeling)).toEqual(['herverdelen']);
  });
});
