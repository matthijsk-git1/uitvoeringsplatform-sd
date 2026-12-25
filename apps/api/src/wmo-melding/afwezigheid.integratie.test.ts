import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { AfwezigheidOpslag } from './adapters/database/afwezigheid-opslag.js';
import { VerdeelOpslag } from './adapters/database/verdeel-opslag.js';
import { AfwezigheidBijhouden } from './application/afwezigheid-bijhouden.js';
import { InvoerMetReden } from './application/melding-herverdelen.js';
import { MeldingVerdelen } from './application/melding-verdelen.js';
import type { Medewerker } from './application/poorten.js';
import { TeamNietGevonden } from './application/werk-overdragen.js';

// Afwezigheid vastleggen en het automatisch verdelen, tegen een echte postgres met de rechten van de app-rol (R-009; ADR-0027, aanvulling
// 2026-12-25; migratie 0076; AUD-069). Eigen team, medewerkers en meldingen per test (LES-0011); alles synthetisch. De klok staat in 2098:
// zo pakt de ronde van een draaiende API deze meldingen niet op.
const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let vandaag: string;
let afwezigheid: AfwezigheidBijhouden;
let verdelen: MeldingVerdelen;
let run: string;

const id = (naam: string) => `${naam}-${run}`;
const wie = (naam: string): Medewerker => ({ id: id(naam), gemeente: vlietdorp, rollen: ['teamleider'] });

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  beheer = beheerdatabase('vlietdorp');
  afwezigheid = new AfwezigheidBijhouden(new AfwezigheidOpslag(databases), () => kalenderdatum(vandaag));
  verdelen = new MeldingVerdelen(new VerdeelOpslag(databases), () => `${vandaag}T09:00:00.000Z`);
});

afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
});

beforeEach(async () => {
  run = randomUUID().slice(0, 8);
  vandaag = '2098-01-06';
  await beheer
    .insertInto('team')
    .values([
      { id: id('noord'), naam: 'Team Noord' },
      { id: id('zuid'), naam: 'Team Zuid' },
    ])
    .execute();
  await beheer
    .insertInto('teamlid')
    .values([
      { team: id('noord'), medewerker: id('tara'), rol: 'teamleider' },
      { team: id('noord'), medewerker: id('daan'), rol: 'consulent' },
      { team: id('noord'), medewerker: id('fatima'), rol: 'consulent' },
      { team: id('zuid'), medewerker: id('zoe'), rol: 'teamleider' },
    ])
    .execute();
  await beheer
    .insertInto('ooit_ingelogd')
    .values([{ medewerker: id('daan') }, { medewerker: id('fatima') }])
    .execute();
  await beheer
    .insertInto('verdeelregel')
    .values({ id: id('VR'), versie: 1, team: id('noord'), soort: 'caseload' })
    .execute();
});

async function verdeelNieuweMelding(naam: string): Promise<string | null> {
  await beheer
    .insertInto('melding')
    .values({ id: id(naam), meldingsdatum: vandaag, ontvangen_op: `${vandaag}T09:00:00Z`, team: id('noord') })
    .execute();
  await verdelen.verdeel(vlietdorp, id(naam));
  const melding = await beheer
    .selectFrom('melding')
    .select('toegewezen_aan')
    .where('id', '=', id(naam))
    .executeTakeFirstOrThrow();
  return melding.toegewezen_aan;
}
const legVast = (naam: string, totEnMet: string | null, van = vandaag) =>
  afwezigheid.legVast(wie('tara'), id('noord'), { medewerker: id(naam), van, totEnMet });
/** Zonder de regels van de opzet: de trigger op team en teamlid schrijft met een ander doel. */
const auditOver = async (objectId: string) =>
  (
    await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype'])
      .where('object_id', '=', objectId)
      .where('doel', '=', 'werk verdelen')
      .orderBy('id')
      .execute()
  ).map((r) => [r.actor, r.handeling, r.objecttype]);

/** Wacht tot een andere backend op `pid` wacht. Na vijf seconden: niemand wacht, dus geen lock. */
async function wachtTotGeblokkeerd(pid: number | undefined): Promise<void> {
  const tot = Date.now() + 5_000;
  while (Date.now() < tot) {
    const { rows } = await sql<{ aantal: number }>`
      select count(*)::int as aantal from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))`.execute(beheer);
    if ((rows[0]?.aantal ?? 0) > 0) return;
    await new Promise((klaar) => setTimeout(klaar, 20));
  }
  throw new Error('Het verzoek wacht niet op de lock van het team');
}

describe('afwezigheid vastleggen (R-009, AUD-069)', () => {
  it('wie afwezig is, krijgt niets; na de einddatum vanzelf weer wel', async () => {
    const vastgelegd = await legVast('daan', null);
    expect(vastgelegd).toEqual({ id: expect.any(String), medewerker: id('daan'), van: '2098-01-06', totEnMet: null });
    expect(await verdeelNieuweMelding('M-1')).toBe(id('fatima'));

    vandaag = '2098-02-10';
    expect(await verdeelNieuweMelding('M-2')).toBe(id('fatima'));
    await afwezigheid.zetEinddatum(wie('tara'), id('noord'), vastgelegd.id, '2098-02-10');
    expect(await verdeelNieuweMelding('M-3')).toBe(id('fatima'));

    vandaag = '2098-02-11';
    expect(await verdeelNieuweMelding('M-4')).toBe(id('daan'));

    expect(await auditOver(id('daan'))).toEqual([
      [id('tara'), 'afwezigheid vastleggen', 'medewerker'],
      [id('tara'), 'afwezigheid wijzigen', 'medewerker'],
    ]);
  });

  it('de teamleider ziet wat loopt en nog komt; een andere teamleider niets', async () => {
    const straks = await legVast('fatima', '2098-03-07', '2098-03-03');
    const nu = await legVast('daan', '2098-01-10');

    expect(await afwezigheid.bekijk(wie('tara'), id('noord'))).toEqual({
      team: id('noord'),
      afwezigheden: [nu, straks],
    });
    await expect(afwezigheid.bekijk(wie('zoe'), id('noord'))).rejects.toBeInstanceOf(TeamNietGevonden);
    await expect(afwezigheid.verwijder(wie('zoe'), id('zuid'), nu.id)).rejects.toBeInstanceOf(TeamNietGevonden);

    await afwezigheid.verwijder(wie('tara'), id('noord'), straks.id);
    vandaag = '2098-01-11';
    expect((await afwezigheid.bekijk(wie('tara'), id('noord'))).afwezigheden).toEqual([]);
    expect(await auditOver(id('noord'))).toEqual([
      [id('tara'), 'afwezigheid raadplegen', 'team'],
      [id('zoe'), 'afwezigheid raadplegen geweigerd', 'team'],
      [id('tara'), 'afwezigheid raadplegen', 'team'],
    ]);
  });

  it('twee keer tegelijk dezelfde periode: één blijft staan, de ander krijgt de reden', async () => {
    const uitkomsten = await Promise.allSettled([legVast('daan', null), legVast('daan', null)]);

    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(
      new InvoerMetReden('valt samen met een andere afwezigheid'),
    );
  });

  // Het beheer neemt de lock op het team, haalt Tara eruit en commit pas als haar verzoek daarop wacht (LES-0015).
  it('een teamleider die intussen uit het team is, legt niets meer vast', async () => {
    let verzoek: Promise<unknown> | undefined;
    await beheer.transaction().execute(async (trx) => {
      const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid,
        pg_advisory_xact_lock(hashtextextended(${`verdelen:${id('noord')}`}, 0))`.execute(trx);
      await trx.deleteFrom('teamlid').where('medewerker', '=', id('tara')).execute();
      verzoek = legVast('daan', null).catch((fout: unknown) => fout);
      await wachtTotGeblokkeerd(rows[0]?.pid);
    });

    expect(await verzoek).toBeInstanceOf(TeamNietGevonden);
    expect(await beheer.selectFrom('afwezigheid').select('id').where('medewerker', '=', id('daan')).execute()).toEqual(
      [],
    );
    expect(await auditOver(id('noord'))).toEqual([[id('tara'), 'afwezigheid vastleggen geweigerd', 'team']]);
  });
});
