import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { KEES_GEGEVENS, MARIEKE_GEGEVENS, TESTBSN_A, TESTBSN_B, vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { MeldingOpslag } from '../wmo-melding/adapters/database/melding-opslag.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { RaadplegingenOpslag } from '../wmo-melding/adapters/database/raadplegingen-opslag.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../wmo-melding/application/melding-inzien.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { AanvraagRegistreren } from './application/aanvraag-registreren.js';
import { AanvraagGeweigerd, AlAangevraagd } from './application/aanvraag-vastleggen.js';
import { AanvraagDoen } from './application/aanvragen.js';
import { AlsnogInstemmen } from './application/alsnog-instemmen.js';

// Aanvragen en registreren (R-025; ADR-0037) tegen de echte database, met de app-rol: de aanvraag, het bericht met
// de uiterste beslisdatum en de auditregel in één transactie; een weigering met een auditregel; een andere gemeente
// ziet niets; en twee tegelijk (ADR-0033, LES-0015): de beheerrol houdt een transactie open, de test wacht tot
// pg_blocking_pids laat zien dat de use case daarop wacht, en commit dan. Zonder pg_sleep. Geen Keycloak nodig; de
// routes met de guards staan in adapters/http/aanvraag.controller.test.ts. Elke test maakt een eigen melding; een
// achtervoegsel per run houdt de test herhaalbaar (LES-0011). Alle gegevens synthetisch.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-AV-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const FATIMA = { id: id('C-15'), gemeente: vlietdorp, rollen: ['consulent'] };
const DAAN = { id: id('C-16'), gemeente: vlietdorp, rollen: ['consulent'] };
const KEES = { id: id('u-kees'), gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: id('u-marieke'), gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const VERSTREKT = '2027-02-01T09:00:00.000Z';
/** 2027-02-08 om 10:15 Nederlandse tijd. */
const NU = '2027-02-08T09:15:00.000Z';
const LOCK_TIMEOUT_MS = 200;

function alsBeheerder(gemeente: GemeenteId): Kysely<Schema> {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    gemeente,
  );
}

let databases: GemeenteDatabases;
/** Met een korte lock_timeout voor de app-rol, zoals lock-timeout.integratie.test.ts. */
let ongeduldig: GemeenteDatabases;
let vd: Kysely<Schema>;
let hs: Kysely<Schema>;
let teller = 0;

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  const vorige = process.env['DB_LOCK_TIMEOUT_MS'];
  process.env['DB_LOCK_TIMEOUT_MS'] = String(LOCK_TIMEOUT_MS);
  try {
    ongeduldig = new GemeenteDatabases(configuratie);
  } finally {
    if (vorige === undefined) delete process.env['DB_LOCK_TIMEOUT_MS'];
    else process.env['DB_LOCK_TIMEOUT_MS'] = vorige;
  }
  vd = alsBeheerder(vlietdorp);
  hs = alsBeheerder(heuvelstad);
});

afterAll(async () => {
  await vd?.destroy();
  await hs?.destroy();
  await databases?.onModuleDestroy();
  await ongeduldig?.onModuleDestroy();
});

const ZONDER_GEGEVENS = {
  voornamen: null,
  achternaam: null,
  geboortedatum: null,
  straat: null,
  huisnummer: null,
  postcode: null,
  woonplaats: null,
};
/**
 * Kees en Marieke krijgen de gegevens die de API zelf ook opslaat. Loopt deze test als eerste, dan werken de specificaties daarna met deze persoon: zonder
 * geboortedatum past een aanvraag voor bijzondere bijstand van Marieke niet in de route (R-062 van inkomen).
 */
function gegevensBij(bsn: string | null) {
  if (bsn !== TESTBSN_A && bsn !== TESTBSN_B) return ZONDER_GEGEVENS;
  const { voornamen, achternaam, geboortedatum, straat, huisnummer, postcode, woonplaats } =
    bsn === TESTBSN_A ? KEES_GEGEVENS : MARIEKE_GEGEVENS;
  return { voornamen, achternaam, geboortedatum, straat, huisnummer, postcode, woonplaats };
}

async function nieuwePersoon(bsn: string | null): Promise<string | undefined> {
  const herkomst = (
    await vd.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()
  ).id;
  const gemaakt = await vd
    .insertInto('persoon')
    .values({
      bsn,
      bsn_herkomst: bsn === null ? null : herkomst,
      ...gegevensBij(bsn),
      gegevens_herkomst: herkomst,
    })
    .onConflict((c) => c.doNothing())
    .returning('id')
    .executeTakeFirst();
  return gemaakt?.id;
}

/** De persoon met dit BSN in Vlietdorp; bestaat hij nog niet, dan nu (gedeeld tussen tests, LES-0011). */
async function persoonMet(bsn: string): Promise<string> {
  const bestaand = await vd.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst();
  return bestaand?.id ?? (await nieuwePersoon(bsn)) ?? persoonMet(bsn);
}

/**
 * Een eigen melding van 2027-01-11, toegewezen aan Fatima, met Kees als cliënt en Marieke als melder namens. Met
 * `verstrekt` staat versie 1 van het verslag op 2027-02-01 bij de cliënt, zodat aanvragen kan (R-016). Met
 * `zonderInstemming` is de cliënt een verse persoon zonder BSN die niet instemde met het portaal. Met `cliëntMetBsn`
 * is de cliënt de persoon met dat BSN, en krijgt hij hier geen instemming.
 */
async function maakMelding(
  opties: { verstrekt?: boolean; zonderInstemming?: boolean; cliëntMetBsn?: string } = {},
): Promise<{
  melding: string;
  kees: string;
}> {
  teller += 1;
  const melding = id(`M-${teller}`);
  const vers = opties.zonderInstemming ? await nieuwePersoon(null) : undefined;
  const kees = vers ?? (await persoonMet(opties.cliëntMetBsn ?? TESTBSN_A));
  const marieke = await persoonMet(TESTBSN_B);
  const herkomst = (
    await vd.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()
  ).id;
  await vd
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2027-01-11',
      toegewezen_aan: FATIMA.id,
      status: 'in behandeling',
      team: 'standaard',
    })
    .execute();
  await vd
    .insertInto('betrokkenheid')
    .values([
      { melding, persoon: kees, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst },
      { melding, persoon: marieke, rol: 'melder namens', koppelgrond: 'zonder BSN', koppelherkomst: herkomst },
    ])
    .execute();
  if (vers === undefined && opties.cliëntMetBsn === undefined) {
    await vd
      .insertInto('instemming_portaal')
      .values({ persoon: kees, tijdstip: '2027-01-11T09:00:00.000Z', herkomst: 'melden in het portaal' })
      .execute();
  }
  if (opties.verstrekt ?? true) {
    const verslag = id(`V-${teller}`);
    await vd.insertInto('verslag').values({ id: verslag, melding }).execute();
    await vd
      .insertInto('verslagversie')
      .values({ verslag, versie: 1, verstrekt_op: VERSTREKT, verstrekt_aan: kees, verstrekt_door: FATIMA.id })
      .execute();
  }
  return { melding, kees };
}

const doen = (bron: GemeenteDatabases = databases) =>
  new AanvraagDoen(new PortaalOpslag(bron), new AanvraagOpslag(bron), () => NU, randomUUID);
const registreren = (bron: GemeenteDatabases = databases) =>
  new AanvraagRegistreren(new AanvraagOpslag(bron), () => NU, randomUUID);

const aanvragenBij = (db: Kysely<Schema>, melding: string) =>
  db.selectFrom('aanvraag').selectAll().where('melding', '=', melding).execute();
const berichtenBij = (melding: string) =>
  vd
    .selectFrom('bericht')
    .select(['id', 'persoon', 'soort', 'beslissing_tot', 'inhoud'])
    .where('melding', '=', melding)
    .where('soort', '=', 'ontvangstbevestiging aanvraag')
    .execute();
const auditOp = (db: Kysely<Schema>, objectId: string) =>
  db
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
    .where('object_id', '=', objectId)
    .orderBy('id')
    .execute();

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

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

describe('aanvragen in het portaal (R-025)', () => {
  it('de cliënt vraagt aan: de aanvraag, het bericht met de uiterste beslisdatum en één auditregel', async () => {
    const { melding, kees } = await maakMelding();

    const antwoord = await doen().aanvragen(KEES, melding, { voorziening: 'hulp-bij-het-huishouden' });

    expect(antwoord.bevestiging).toMatchObject({
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      // Twee weken na 2027-02-08 (B-001 art. 2.3.5 lid 2).
      beslistermijn: { einddatum: '2027-02-22' },
    });
    const [rij, ...meer] = await aanvragenBij(vd, melding);
    expect(meer).toEqual([]);
    expect(rij).toMatchObject({
      id: antwoord.id,
      voorziening: 'hulp-bij-het-huishouden',
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      geregistreerd_op: null,
      geregistreerd_door: null,
    });
    expect(new Date(rij?.ontvangen_op ?? 0).toISOString()).toBe(NU);
    const berichten = await berichtenBij(melding);
    expect(berichten).toHaveLength(1);
    expect(berichten[0]).toMatchObject({ persoon: kees, beslissing_tot: '2027-02-22' });
    expect(berichten[0]?.inhoud).toMatchObject({ regel: 'R-025', aanvraagdatum: '2027-02-08' });
    // De actor is de persoon, niet het account en nooit het BSN (ADR-0025).
    expect(await auditOp(vd, antwoord.id)).toEqual([
      { actor: kees, actortype: 'persoon', handeling: 'aanvragen', objecttype: 'aanvraag', doel: 'aanvraag doen' },
    ]);
    expect(JSON.stringify(await auditOp(vd, antwoord.id))).not.toContain(TESTBSN_A);
  });

  it('alsnog instemmen bij het aanvragen: de instemming met de herkomst, en de bevestiging als bericht (besluit 9)', async () => {
    // Een inwoner met een gereserveerd testnummer dat deze database nog niet kent: de database blijft staan, en een
    // persoon uit een eerdere run kan al hebben ingestemd (LES-0011).
    const bekend = new Set((await vd.selectFrom('persoon').select('bsn').execute()).map((p) => p.bsn));
    const bsn = vrijeTestnummers().find((nummer) => !bekend.has(nummer));
    if (bsn === undefined) throw new Error('Geen vrij testnummer meer in deze database');
    const { melding, kees: cliënt } = await maakMelding({ cliëntMetBsn: bsn });
    const inwoner = { id: id('u-alsnog'), gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(bsn) };

    const antwoord = await doen().aanvragen(inwoner, melding, { voorziening: 'begeleiding', instemmingPortaal: true });

    const instemmingen = await vd
      .selectFrom('instemming_portaal')
      .select(['herkomst'])
      .where('persoon', '=', cliënt)
      .execute();
    expect(instemmingen).toEqual([{ herkomst: 'aanvragen in het portaal' }]);
    expect(await berichtenBij(melding)).toMatchObject([{ persoon: cliënt, beslissing_tot: '2027-02-22' }]);
    // Geen eigen auditregel voor de instemming: ze hoort bij de handeling aanvragen.
    expect((await auditOp(vd, antwoord.id)).map((a) => a.handeling)).toEqual(['aanvragen']);
    expect(JSON.stringify(await auditOp(vd, antwoord.id))).not.toContain(bsn);
  });

  it('een tweede keer: AlAangevraagd, geen tweede aanvraag of bericht, een auditregel op de aanvraag', async () => {
    const { melding } = await maakMelding();
    const eerste = await doen().aanvragen(KEES, melding, { voorziening: 'begeleiding' });

    expect(await fout(doen().aanvragen(KEES, melding, { voorziening: 'begeleiding' }))).toBeInstanceOf(AlAangevraagd);

    expect(await aanvragenBij(vd, melding)).toHaveLength(1);
    expect(await berichtenBij(melding)).toHaveLength(1);
    expect((await auditOp(vd, eerste.id)).map((a) => a.handeling)).toEqual(['aanvragen', 'aanvragen geweigerd']);
  });

  it('nog geen verslag en de onderzoekstermijn loopt nog: geweigerd met een auditregel, niets geschreven (R-016)', async () => {
    const { melding } = await maakMelding({ verstrekt: false });

    const f = await fout(doen().aanvragen(KEES, melding, { voorziening: 'begeleiding' }));

    expect(f).toBeInstanceOf(AanvraagGeweigerd);
    expect(await aanvragenBij(vd, melding)).toEqual([]);
    expect(await berichtenBij(melding)).toEqual([]);
    expect((await auditOp(vd, melding)).map((a) => a.handeling)).toEqual(['aanvragen geweigerd']);
  });

  it('wie namens de cliënt meldde: MeldingNietGevonden met een auditregel, niets geschreven', async () => {
    const { melding } = await maakMelding();

    expect(await fout(doen().aanvragen(MARIEKE, melding, { voorziening: 'begeleiding' }))).toBeInstanceOf(
      MeldingNietGevonden,
    );

    expect(await aanvragenBij(vd, melding)).toEqual([]);
    expect((await auditOp(vd, melding)).map((a) => a.handeling)).toEqual(['aanvragen geweigerd']);
  });

  it('een inwoner van Heuvelstad met hetzelfde BSN: niet gevonden; de auditregel staat in Heuvelstad, niets in Vlietdorp', async () => {
    const { melding } = await maakMelding();

    const f = await fout(doen().aanvragen({ ...KEES, gemeente: heuvelstad }, melding, { voorziening: 'begeleiding' }));

    expect(f).toBeInstanceOf(MeldingNietGevonden);
    expect(await aanvragenBij(vd, melding)).toEqual([]);
    expect(await aanvragenBij(hs, melding)).toEqual([]);
    expect(await auditOp(vd, melding)).toEqual([]);
    expect((await auditOp(hs, melding)).map((a) => a.handeling)).toEqual(['aanvragen geweigerd']);
  });
});

describe('een aanvraag registreren (R-025)', () => {
  const POST = { voorziening: 'begeleiding', weg: 'post', dagVanOntvangst: '2027-02-05' };

  it('de consulent van de melding: de aanvraagdatum is de dag van ontvangst, met wie en wanneer registreerde', async () => {
    const { melding, kees } = await maakMelding();

    const antwoord = await registreren().registreer(FATIMA, melding, POST);

    expect(antwoord.bevestiging).toMatchObject({ aanvraagdatum: '2027-02-05', weg: 'post' });
    const [rij] = await aanvragenBij(vd, melding);
    expect(rij).toMatchObject({
      aanvraagdatum: '2027-02-05',
      weg: 'post',
      ontvangen_op: null,
      geregistreerd_door: FATIMA.id,
    });
    expect(new Date(rij?.geregistreerd_op ?? 0).toISOString()).toBe(NU);
    expect(await berichtenBij(melding)).toMatchObject([{ persoon: kees, beslissing_tot: '2027-02-19' }]);
    expect(await auditOp(vd, antwoord.id)).toEqual([
      {
        actor: FATIMA.id,
        actortype: 'medewerker',
        handeling: 'aanvraag registreren',
        objecttype: 'aanvraag',
        doel: 'besluit voorbereiden',
      },
    ]);
  });

  it('de werkvoorraad leest de aanvraagdatum mee, voor de lopende termijn (R-027); zonder aanvraag null', async () => {
    const { melding } = await maakMelding();
    const { melding: zonder } = await maakMelding();
    await registreren().registreer(FATIMA, melding, POST);
    const opslag = new MeldingOpslag(databases);

    expect(await opslag.haal(vlietdorp, melding)).toMatchObject({ aanvraagdatum: '2027-02-05' });
    expect(await opslag.haal(vlietdorp, zonder)).toMatchObject({ aanvraagdatum: null });
    const lijst = await opslag.toegewezenAan(vlietdorp, FATIMA.id);
    expect(lijst.find((m) => m.id === melding)).toMatchObject({
      aanvraagdatum: '2027-02-05',
      eersteVerstrekking: VERSTREKT,
    });
    const team = await opslag.bijTeams(vlietdorp, ['standaard']);
    expect(team.find((m) => m.id === melding)?.aanvraagdatum).toBe('2027-02-05');
  });

  it('wie zag mijn gegevens: de registratie is naar de cliënt te herleiden, met de melding (R-024, ADR-0036)', async () => {
    const { melding, kees } = await maakMelding();
    await registreren().registreer(FATIMA, melding, POST);

    const sporen = await new RaadplegingenOpslag(databases).binnen(vlietdorp, (opslag) => opslag.sporenVan(kees));

    expect(sporen.filter((s) => s.objecttype === 'aanvraag' && s.melding?.id === melding)).toMatchObject([
      { actor: FATIMA.id, handeling: 'aanvraag registreren', doel: 'besluit voorbereiden', rolInZaak: 'cliënt' },
    ]);
  });

  it('een cliënt zonder instemming met het portaal: de aanvraag wel, geen bericht (Awb 2:14)', async () => {
    const { melding } = await maakMelding({ zonderInstemming: true });

    await registreren().registreer(FATIMA, melding, POST);

    expect(await aanvragenBij(vd, melding)).toHaveLength(1);
    expect(await berichtenBij(melding)).toEqual([]);
  });

  it('een consulent zonder toewijzing: MeldingNietGevonden met een auditregel, niets geschreven', async () => {
    const { melding } = await maakMelding();

    expect(await fout(registreren().registreer(DAAN, melding, POST))).toBeInstanceOf(MeldingNietGevonden);

    expect(await aanvragenBij(vd, melding)).toEqual([]);
    expect(await auditOp(vd, melding)).toEqual([
      {
        actor: DAAN.id,
        actortype: 'medewerker',
        handeling: 'aanvraag registreren geweigerd',
        objecttype: 'melding',
        doel: 'besluit voorbereiden',
      },
    ]);
  });

  it('een consulent van Heuvelstad met hetzelfde ID: niet gevonden, niets in Vlietdorp', async () => {
    const { melding } = await maakMelding();

    const f = await fout(registreren().registreer({ ...FATIMA, gemeente: heuvelstad }, melding, POST));

    expect(f).toBeInstanceOf(MeldingNietGevonden);
    expect(await aanvragenBij(vd, melding)).toEqual([]);
    expect(await auditOp(vd, melding)).toEqual([]);
    expect((await auditOp(hs, melding)).map((a) => a.handeling)).toEqual(['aanvraag registreren geweigerd']);
  });
});

describe('later alsnog instemmen (R-025)', () => {
  const instemmen = () => new AlsnogInstemmen(new PortaalOpslag(databases), new AanvraagOpslag(databases), () => NU);
  const instemmingenVan = (persoon: string) =>
    vd.selectFrom('instemming_portaal').select('herkomst').where('persoon', '=', persoon).execute();

  /** Een aanvraag van een verse inwoner die nog niet instemde. */
  async function aangevraagd() {
    const bekend = new Set((await vd.selectFrom('persoon').select('bsn').execute()).map((p) => p.bsn));
    const bsn = vrijeTestnummers().find((nummer) => !bekend.has(nummer));
    if (bsn === undefined) throw new Error('Geen vrij testnummer meer in deze database');
    const { melding, kees: cliënt } = await maakMelding({ cliëntMetBsn: bsn });
    const inwoner = { id: id('u-later'), gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(bsn) };
    const { id: aanvraag } = await doen().aanvragen(inwoner, melding, { voorziening: 'begeleiding' });
    return { melding, cliënt, inwoner, aanvraag };
  }

  it('twee keer tegelijk geeft één instemming met de herkomst, zonder bericht achteraf; Marieke kan het niet', async () => {
    const { melding, cliënt, inwoner, aanvraag } = await aangevraagd();
    const marieke = { ...inwoner, id: id('u-marieke'), bsn: parseBsn(TESTBSN_B) };
    expect(await fout(instemmen().stemIn(marieke, melding))).toBeInstanceOf(MeldingNietGevonden);
    expect(await instemmingenVan(cliënt)).toEqual([]);

    const uitkomsten = await Promise.all([1, 2].map(() => fout(instemmen().stemIn(inwoner, melding))));

    expect(uitkomsten.filter((u) => u === undefined)).toHaveLength(1);
    expect(uitkomsten.find((u) => u !== undefined)).toMatchObject({ reden: 'al ingestemd' });
    expect(await instemmingenVan(cliënt)).toEqual([{ herkomst: 'later in het portaal' }]);
    expect(await berichtenBij(melding)).toEqual([]);
    expect((await auditOp(vd, aanvraag)).map((a) => a.handeling).sort()).toEqual([
      'aanvragen',
      'instemmen met het portaal',
      'instemmen met het portaal geweigerd',
    ]);
  });

  it('terwijl de besluitvormer vaststelt: instemmen wacht, ziet het besluit en verandert niets', async () => {
    const { melding, cliënt, inwoner, aanvraag } = await aangevraagd();
    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await sql`insert into conceptbeschikking (aanvraag, volgnummer, motivering, opgeslagen_door, opgeslagen_op)
          values (${aanvraag}, 1, 'Synthetisch', ${FATIMA.id}, ${NU})`.execute(trx);
        await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
          values (${aanvraag}, 1, 1, ${FATIMA.id}, ${NU})`.execute(trx);
        await sql`insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening,
            vastgesteld_op, vastgesteld_door)
          values (${aanvraag}, 1, '{"synthetisch": true}', '1', 'nooit', 'post', '2027-02-08', ${NU}, 'u-proef')`.execute(
          trx,
        );
      },
      () => instemmen().stemIn(inwoner, melding),
    );
    expect(weigering(uitkomst)).toMatchObject({ reden: 'al vastgesteld' });
    expect(await instemmingenVan(cliënt)).toEqual([]);
  });
});

describe('twee tegelijk (ADR-0033)', () => {
  it('de cliënt vraagt aan terwijl de consulent registreert: de tweede wacht, ziet de eerste en krijgt AlAangevraagd', async () => {
    const { melding } = await maakMelding();
    const eerste = id(`A-eerst-${teller}`);

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('aanvraag')
          .values({
            id: eerste,
            melding,
            voorziening: 'begeleiding',
            aanvraagdatum: '2027-02-05',
            weg: 'post',
            ontvangen_op: null,
            geregistreerd_op: NU,
            geregistreerd_door: FATIMA.id,
          })
          .execute();
      },
      () => doen().aanvragen(KEES, melding, { voorziening: 'begeleiding' }),
    );

    expect(weigering(uitkomst)).toBeInstanceOf(AlAangevraagd);
    expect((await aanvragenBij(vd, melding)).map((a) => a.id)).toEqual([eerste]);
    expect(await berichtenBij(melding)).toEqual([]);
    expect((await auditOp(vd, eerste)).map((a) => a.handeling)).toEqual(['aanvragen geweigerd']);
  });

  it('de melding blijft bezet: MeldingBezet, één auditregel `aanvragen bezet`, niets geschreven', async () => {
    const { melding } = await maakMelding();
    let los = (): void => undefined;
    const wacht = new Promise<void>((klaar) => {
      los = klaar;
    });
    const vast = vd.transaction().execute(async (trx) => {
      await vergrendel(trx, melding);
      await wacht;
    });

    try {
      // Geeft de eerste de tijd om de lock te nemen.
      await new Promise((klaar) => setTimeout(klaar, 100));
      const f = await fout(doen(ongeduldig).aanvragen(KEES, melding, { voorziening: 'begeleiding' }));
      expect(f).toBeInstanceOf(MeldingBezet);
    } finally {
      los();
      await vast;
    }

    expect(await aanvragenBij(vd, melding)).toEqual([]);
    expect((await auditOp(vd, melding)).map((a) => a.handeling)).toEqual(['aanvragen bezet']);
  });
});
