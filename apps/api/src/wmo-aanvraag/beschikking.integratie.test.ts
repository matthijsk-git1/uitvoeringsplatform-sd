import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { RaadplegingenOpslag } from '../wmo-melding/adapters/database/raadplegingen-opslag.js';
import { MeldingNietGevonden } from '../wmo-melding/application/melding-inzien.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { BeschikkingVoorbereiden } from './application/beschikking-voorbereiden.js';
import { Besluiten } from './application/besluiten.js';
import { BeschikkingGeweigerd, StandVeranderd } from './application/dossier.js';

// De conceptbeschikking en de toets (R-028, R-029; ADR-0037) tegen de echte database, met de app-rol: Vlietdorp
// toetst altijd, Heuvelstad nooit (migratie 0029). De versies, de aanbieding en de toets als rijen; de stand
// afgeleid; de lijst Besluiten in één query; een andere gemeente ziet niets; en twee tegelijk (ADR-0033, LES-0015)
// met een open transactie van de beheerrol en pg_blocking_pids, zonder pg_sleep. Geen Keycloak nodig; de routes met
// de guards staan in adapters/http/beschikking.controller.test.ts. Elke test maakt een eigen zaak; een achtervoegsel
// per run houdt de test herhaalbaar (LES-0011). Alle gegevens synthetisch.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-BS-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const FATIMA = { id: id('C-15'), gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: id('T-1'), gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const IRIS = { id: id('C-21'), gemeente: heuvelstad, rollen: ['consulent'] };
const HANNA = { id: id('T-2'), gemeente: heuvelstad, rollen: ['teamleider', 'besluitvormer'] };
const NU = '2027-02-09T09:00:00.000Z';
const CONCEPT = {
  motivering: 'Synthetische motivering: uit het onderzoek volgt dat ondersteuning nodig is.',
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
};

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
let vd: Kysely<Schema>;
let hs: Kysely<Schema>;
let teller = 0;

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  vd = alsBeheerder(vlietdorp);
  hs = alsBeheerder(heuvelstad);
});

afterAll(async () => {
  await vd?.destroy();
  await hs?.destroy();
  await databases?.onModuleDestroy();
});

/** Een eigen melding met een cliënt zonder BSN, een verstrekt verslag en een aanvraag van 2027-02-08. */
async function maakZaak(db: Kysely<Schema>, consulent: string, voorziening: string) {
  teller += 1;
  const melding = id(`M-${teller}`);
  const aanvraag = id(`A-${teller}`);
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
    .values({
      id: melding,
      meldingsdatum: '2027-01-11',
      toegewezen_aan: consulent,
      status: 'in behandeling',
      team: 'standaard',
    })
    .execute();
  await db
    .insertInto('betrokkenheid')
    .values({ melding, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst })
    .execute();
  const verslag = id(`V-${teller}`);
  await db.insertInto('verslag').values({ id: verslag, melding }).execute();
  await db
    .insertInto('verslagversie')
    .values({
      verslag,
      versie: 1,
      verstrekt_op: '2027-02-01T09:00:00.000Z',
      verstrekt_aan: persoon,
      verstrekt_door: consulent,
    })
    .execute();
  await db
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening,
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00.000Z',
      geregistreerd_op: null,
      geregistreerd_door: null,
    })
    .execute();
  return { melding, aanvraag, persoon };
}

const voorbereiden = () => new BeschikkingVoorbereiden(new AanvraagOpslag(databases), () => NU);
const besluiten = () => new Besluiten(new AanvraagOpslag(databases), () => NU);

const auditOp = (db: Kysely<Schema>, objectId: string) =>
  db
    .selectFrom('audit')
    .select(['actor', 'handeling', 'objecttype', 'doel'])
    .where('object_id', '=', objectId)
    .orderBy('id')
    .execute();

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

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
async function terwijlDeEersteVasthoudt(
  eerst: (trx: Transaction<Schema>) => Promise<void>,
  tweede: () => Promise<unknown>,
): Promise<unknown> {
  let uitkomst: Promise<unknown> | undefined;
  await vd.transaction().execute(async (trx) => {
    await eerst(trx);
    const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(trx);
    const pid = rows[0]?.pid;
    if (pid === undefined) throw new Error('Geen pid');
    uitkomst = fout(tweede());
    await wachtTotGeblokkeerd(pid);
  });
  if (uitkomst === undefined) throw new Error('De tweede is niet gestart');
  return uitkomst;
}

const vergrendel = (trx: Transaction<Schema>, melding: string) =>
  trx.selectFrom('melding').select('id').where('id', '=', melding).forNoKeyUpdate().execute();

describe('Vlietdorp: voorbereiden, aanbieden en toetsen (toets altijd)', () => {
  it('V-E16: opslaan, aanbieden, goedkeuren: de rijen, de afgeleide stand en de audit', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden');

    const leeg = await voorbereiden().inzien(FATIMA, melding);
    const opgeslagen = await voorbereiden().opslaan(FATIMA, melding, CONCEPT);
    const aangeboden = await voorbereiden().aanbieden(FATIMA, melding, { versie: 1 });
    const inDeLijst = (await besluiten().lijst(TARA)).besluiten.filter((b) => b.aanvraag === aanvraag);
    const gezien = await besluiten().inzien(TARA, aanvraag);
    const getoetst = await besluiten().keurGoed(TARA, aanvraag, { versie: 1 });

    expect(leeg).toMatchObject({
      aanvraag: { id: aanvraag, voorziening: { naam: 'hulp bij het huishouden' } },
      toets: 'altijd',
      stand: null,
      vast: {
        namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
        mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
        verslag: { versie: 1 },
      },
    });
    expect(opgeslagen).toMatchObject({ stand: 'concept', concept: { versie: 1, ...CONCEPT, opgeslagenOp: NU } });
    expect(aangeboden).toMatchObject({ stand: 'wacht op toets' });
    expect(inDeLijst).toEqual([
      {
        aanvraag,
        melding,
        voorziening: 'hulp bij het huishouden',
        uitersteDatum: '2027-02-22',
        stand: 'wacht op toets',
      },
    ]);
    expect(gezien).toMatchObject({
      stand: 'wacht op toets',
      concept: CONCEPT,
      verslag: { versie: 1, onderwerpen: [] },
    });
    expect(getoetst.stand).toBe('wacht op vaststellen');
    expect((await besluiten().lijst(TARA)).besluiten.find((b) => b.aanvraag === aanvraag)?.stand).toBe(
      'wacht op vaststellen',
    );

    const toets = await vd.selectFrom('toets').selectAll().where('aanvraag', '=', aanvraag).execute();
    expect(toets).toMatchObject([{ volgnummer: 1, uitkomst: 'goedgekeurd', reden: null, getoetst_door: TARA.id }]);
    expect(
      (await auditOp(vd, aanvraag)).map(
        (a) => `${a.actor === TARA.id ? 'tara' : 'fatima'}: ${a.handeling} (${a.doel})`,
      ),
    ).toEqual([
      'fatima: raadplegen (besluit voorbereiden)',
      'fatima: beschikking voorbereiden (besluit voorbereiden)',
      'fatima: beschikking voorbereiden (besluit voorbereiden)',
      'tara: raadplegen (besluit toetsen)',
      'tara: raadplegen (besluit toetsen)',
      'tara: toetsen (besluit toetsen)',
      'tara: raadplegen (besluit nemen)',
    ]);
    expect((await auditOp(vd, aanvraag)).every((a) => a.objecttype === 'beschikking')).toBe(true);
  });

  it('V-E20: terugsturen met een reden, een nieuwe versie, opnieuw aanbieden; elke versie blijft een rij', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1 });

    await besluiten().stuurTerug(TARA, aanvraag, { versie: 1, reden: 'Synthetisch: de einddatum ontbreekt' });
    const gezien = await voorbereiden().inzien(FATIMA, melding);
    await voorbereiden().opslaan(FATIMA, melding, {
      ...CONCEPT,
      motivering: `${CONCEPT.motivering} Tot en met 31 augustus.`,
    });
    const opnieuw = await voorbereiden().aanbieden(FATIMA, melding, { versie: 2 });

    expect(gezien).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'Synthetisch: de einddatum ontbreekt' },
    });
    expect(opnieuw).toMatchObject({ stand: 'wacht op toets', concept: { versie: 2 } });
    const versies = await vd
      .selectFrom('conceptbeschikking')
      .select(['volgnummer', 'opgeslagen_door'])
      .where('aanvraag', '=', aanvraag)
      .orderBy('volgnummer')
      .execute();
    expect(versies).toEqual([
      { volgnummer: 1, opgeslagen_door: FATIMA.id },
      { volgnummer: 2, opgeslagen_door: FATIMA.id },
    ]);
  });

  it('V-E22: de raadpleging door de toetser is naar de cliënt te herleiden (R-024, ADR-0036)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1 });
    await besluiten().inzien(TARA, aanvraag);

    const sporen = await new RaadplegingenOpslag(databases).binnen(vlietdorp, (opslag) => opslag.sporenVan(persoon));

    expect(
      sporen
        .filter((s) => s.objecttype === 'beschikking' && s.actor === TARA.id)
        .map((s) => `${s.handeling} ${s.doel}`),
    ).toEqual(['raadplegen besluit toetsen']);
    expect(sporen.filter((s) => s.objecttype === 'beschikking').every((s) => s.melding?.id === melding)).toBe(true);
  });

  it('een toetser van Heuvelstad: niet gevonden, de auditregel in Heuvelstad, niets in Vlietdorp', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1 });
    const vreemd = { ...TARA, gemeente: heuvelstad };

    expect(await fout(besluiten().inzien(vreemd, aanvraag))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(besluiten().keurGoed(vreemd, aanvraag, { versie: 1 }))).toBeInstanceOf(MeldingNietGevonden);
    expect((await besluiten().lijst(vreemd)).besluiten.filter((b) => b.aanvraag === aanvraag)).toEqual([]);

    expect(await vd.selectFrom('toets').select('aanvraag').where('aanvraag', '=', aanvraag).execute()).toEqual([]);
    expect((await auditOp(hs, aanvraag)).map((a) => a.handeling)).toEqual([
      'raadplegen geweigerd',
      'toetsen geweigerd',
    ]);
    expect((await auditOp(vd, aanvraag)).filter((a) => a.actor === TARA.id)).toEqual([]);
  });
});

describe('Heuvelstad: zonder toets (toets nooit)', () => {
  it('V-E17: na het aanbieden wacht de beschikking op vaststellen; toetsen wordt geweigerd', async () => {
    const { melding, aanvraag } = await maakZaak(hs, IRIS.id, 'begeleiding');
    const toetser = { ...HANNA, rollen: [...HANNA.rollen, 'toetser'] };

    await voorbereiden().opslaan(IRIS, melding, {
      ...CONCEPT,
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    const aangeboden = await voorbereiden().aanbieden(IRIS, melding, { versie: 1 });
    const f = await fout(besluiten().keurGoed(toetser, aanvraag, { versie: 1 }));
    const gezien = await besluiten().inzien(HANNA, aanvraag);

    expect(aangeboden).toMatchObject({
      toets: 'nooit',
      stand: 'wacht op vaststellen',
      vast: { namens: 'namens het college van burgemeester en wethouders van Heuvelstad, teammanager Wmo' },
    });
    expect(f).toBeInstanceOf(BeschikkingGeweigerd);
    expect(f).toMatchObject({ reden: 'geen toets in deze gemeente' });
    expect(gezien.stand).toBe('wacht op vaststellen');
    expect((await besluiten().lijst(HANNA)).besluiten.find((b) => b.aanvraag === aanvraag)).toMatchObject({
      stand: 'wacht op vaststellen',
    });
    expect(await hs.selectFrom('toets').select('aanvraag').where('aanvraag', '=', aanvraag).execute()).toEqual([]);
    expect((await auditOp(hs, aanvraag)).map((a) => a.handeling)).toEqual([
      'beschikking voorbereiden',
      'beschikking voorbereiden',
      'toetsen geweigerd',
      'raadplegen',
      'raadplegen',
    ]);
  });
});

describe('twee tegelijk (ADR-0033)', () => {
  it('twee keer aanbieden: de tweede wacht, ziet de eerste en krijgt 409 al aangeboden, met een auditregel', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT);

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('aanbieding')
          .values({ aanvraag, volgnummer: 1, aangeboden_door: FATIMA.id, aangeboden_op: NU })
          .execute();
      },
      () => voorbereiden().aanbieden(FATIMA, melding, { versie: 1 }),
    );

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'al aangeboden' });
    expect(
      await vd.selectFrom('aanbieding').select('volgnummer').where('aanvraag', '=', aanvraag).execute(),
    ).toHaveLength(1);
    expect((await auditOp(vd, aanvraag)).at(-1)?.handeling).toBe('beschikking voorbereiden geweigerd');
  });

  it('de consulent slaat een nieuwe versie op terwijl de toetser goedkeurt: de toets wacht en vervalt (409)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1 });

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('conceptbeschikking')
          .values({
            aanvraag,
            volgnummer: 2,
            motivering: 'Synthetisch: aangepast',
            ingangsdatum: '2027-03-01',
            einddatum: '2027-09-30',
            omvang_volume: 3,
            omvang_eenheid: 'uur',
            omvang_frequentie: 'per week',
            opgeslagen_door: FATIMA.id,
            opgeslagen_op: NU,
          })
          .execute();
      },
      () => besluiten().keurGoed(TARA, aanvraag, { versie: 1 }),
    );

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'niet in deze stand' });
    expect(await vd.selectFrom('toets').select('aanvraag').where('aanvraag', '=', aanvraag).execute()).toEqual([]);
    expect((await auditOp(vd, aanvraag)).at(-1)).toMatchObject({ actor: TARA.id, handeling: 'toetsen geweigerd' });
  });
});
