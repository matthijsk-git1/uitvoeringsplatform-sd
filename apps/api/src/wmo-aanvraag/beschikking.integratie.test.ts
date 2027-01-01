import { Audittrail } from '../audit/audittrail.js';
import { MeldingOpslag } from '../wmo-melding/adapters/database/melding-opslag.js';
import { WerkvoorraadBekijken } from '../wmo-melding/application/werkvoorraad-bekijken.js';
import { TakenBekijken } from '../wmo-melding/application/taken-bekijken.js';
import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import type { Brp, BrpPersoon } from '../personen/application/brp.js';
import { willekeurigTestnummer } from '../testhulp/bsn.testhulp.js';
import { RaadplegingenOpslag } from '../wmo-melding/adapters/database/raadplegingen-opslag.js';
import { MeldingInzien, MeldingNietGevonden } from '../wmo-melding/application/melding-inzien.js';
import { regelVoor, wachtOpBij } from '../wmo-melding/application/werkvoorraad-regel.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { IwmoBerichten } from './adapters/iwmo/iwmo-berichten.js';
import { IwmoXsd } from './adapters/iwmo/xsd.js';
import { AanvraagIntrekken } from './application/aanvraag-intrekken.js';
import { BeschikkingPerPost } from './application/beschikking-per-post.js';
import { BeschikkingVoorbereiden } from './application/beschikking-voorbereiden.js';
import { Besluiten } from './application/besluiten.js';
import { BeschikkingGeweigerd, GeenRol, StandVeranderd } from './application/dossier.js';
import { OpnieuwVersturenKanNiet, ToewijzingOpnieuwVersturen } from './application/opnieuw-versturen.js';
import { AanvraagAanvullen } from './application/aanvullen.js';
import { ReactieEnUitstel } from './application/reactie-en-uitstel.js';
import { leesAfgerondeZaken } from '../wmo-melding/adapters/database/afgeronde-zaken-lezen.js';
import { ToewijzingBijBekendmaken } from './application/toewijzing-bij-bekendmaken.js';
import { BeschikkingVaststellen } from './application/vaststellen.js';
import { leesOndertekening } from '../ondertekening/adapters/database/ondertekening-lezen.js';
import { wmoproduct } from '../testhulp/product.testhulp.js';
import { aantalAangeboden, zetOndertekening } from '../testhulp/ondertekening.testhulp.js';

// De conceptbeschikking en de toets (R-028, R-029; ADR-0037) tegen de echte database, met de app-rol: Vlietdorp
// toetst altijd, Heuvelstad nooit (migratie 0029). De versies, de aanbieding en de toets als rijen; de stand
// afgeleid; de lijst Besluiten in één query; een andere gemeente ziet niets; en twee tegelijk (ADR-0033, LES-0015)
// met een open transactie van de beheerrol en pg_blocking_pids, zonder pg_sleep. Geen Keycloak nodig; de routes met
// de guards staan in adapters/http/beschikking.controller.test.ts. Elke test maakt een eigen zaak; een achtervoegsel
// per run houdt de test herhaalbaar (LES-0011). Alle gegevens synthetisch.
// Bij het bekendmaken ook de toewijzing en het bericht in de uitgaande wachtrij (R-031; ADR-0038, migratie 0032): de
// echte XML tegen de XSD van iWmo 3.2 (eerst `bash scripts/ci/iwmo-xsd.sh`), en de app-rol leest de XML niet terug.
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
/** Wat het scherm meestuurt bij versie 1 van het concept en versie 1 van het verslag. */
const V1 = { versie: 1, verslagversie: 1 };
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
let xsd: IwmoXsd;

/** De BRP in deze test: elke persoon met een BSN is dezelfde verzonnen persoon. Geen echte gegevens. */
const VERZONNEN: BrpPersoon = {
  voornamen: 'Sam',
  achternaam: 'van Voorbeeld',
  voorvoegsel: 'van',
  geslachtsnaam: 'Voorbeeld',
  geslacht: 'onbekend',
  geboortedatum: '1970-01-01',
  straat: 'Voorbeeldstraat',
  huisnummer: '12B',
  huisnummerGetal: 12,
  huisletter: 'B',
  postcode: '0000ZZ',
  woonplaats: 'Vlietdorp',
};
const brp: Brp = { bevraag: async () => VERZONNEN };

beforeAll(() => {
  xsd = IwmoXsd.laad();
  databases = new GemeenteDatabases(configuratie);
  vd = alsBeheerder(vlietdorp);
  hs = alsBeheerder(heuvelstad);
});

afterAll(async () => {
  xsd?.sluit();
  await vd?.destroy();
  await hs?.destroy();
  await databases?.onModuleDestroy();
});

/**
 * Een gereserveerd testnummer dat deze database nog niet als persoon kent; de reeks is klein, dus de test vraagt het
 * na (LES-0011), en alleen een zaak die echt wordt bekendgemaakt krijgt een BSN.
 */
async function nieuwBsn(db: Kysely<Schema>): Promise<string> {
  for (let poging = 0; poging < 200; poging += 1) {
    const bsn = willekeurigTestnummer();
    const bekend = await db.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst();
    if (!bekend) return bsn;
  }
  throw new Error('Geen vrij testnummer meer in deze database; gooi het volume weg met pnpm infra:down');
}

/**
 * Een eigen melding met een cliënt, een verstrekt verslag en een aanvraag van 2027-02-08. De cliënt heeft een BSN,
 * tenzij `metBsn` false is: zonder BSN kan er geen toewijzing via het berichtenverkeer (R-031).
 */
async function maakZaak(db: Kysely<Schema>, consulent: string, voorziening: string, metBsn = true) {
  teller += 1;
  const bsn = metBsn ? await nieuwBsn(db) : null;
  const melding = id(`M-${teller}`);
  const aanvraag = id(`A-${teller}`);
  const herkomst = (
    await db.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()
  ).id;
  const persoon = (
    await db
      .insertInto('persoon')
      .values({
        bsn,
        bsn_herkomst: bsn === null ? null : herkomst,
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
  return { melding, aanvraag, persoon, bsn };
}

const voorbereiden = () =>
  new BeschikkingVoorbereiden(
    new AanvraagOpslag(databases),
    () => NU,
    new ToewijzingBijBekendmaken(randomUUID, brp, new IwmoBerichten(xsd)),
  );
const besluiten = () => new Besluiten(new AanvraagOpslag(databases), () => NU);
/** 2027-02-15 om 11:00 Nederlandse tijd (GC-151). */
const BEKENDMAKEN = '2027-02-15T10:00:00.000Z';
const vaststellen = () =>
  new BeschikkingVaststellen(
    new AanvraagOpslag(databases),
    () => BEKENDMAKEN,
    randomUUID,
    'proefversie',
    brp,
    new IwmoBerichten(xsd),
  );
/** 2027-02-17 om 11:00 Nederlandse tijd: twee dagen na het vaststellen (GC-199). */
const VERSTUREN = '2027-02-17T10:00:00.000Z';
const perPost = () =>
  new BeschikkingPerPost(new AanvraagOpslag(databases), () => VERSTUREN, randomUUID, brp, new IwmoBerichten(xsd));
const intrekken = () => new AanvraagIntrekken(new AanvraagOpslag(databases), () => BEKENDMAKEN, randomUUID);
const INTREKKING = { dag: '2027-02-12', weg: 'telefoon' };
const toewijzingenBij = (db: Kysely<Schema>, aanvraag: string) =>
  db.selectFrom('toewijzing_aanbieder').selectAll().where('aanvraag', '=', aanvraag).execute();
const uitgaandBij = (db: Kysely<Schema>, toewijzing: string) =>
  db.selectFrom('uitgaand_bericht').selectAll().where('toewijzing', '=', toewijzing).execute();
const stemIn = (db: Kysely<Schema>, persoon: string) =>
  db
    .insertInto('instemming_portaal')
    .values({ persoon, tijdstip: '2027-01-11T09:00:00.000Z', herkomst: 'melden in het portaal' })
    .execute();
const statusVan = async (db: Kysely<Schema>, melding: string) =>
  (await db.selectFrom('melding').select('status').where('id', '=', melding).executeTakeFirstOrThrow()).status;
const berichtenBij = (db: Kysely<Schema>, melding: string) =>
  db
    .selectFrom('bericht')
    .select(['persoon', 'soort', 'inhoud', 'toegankelijk_op', 'bezwaar_tot'])
    .where('melding', '=', melding)
    .execute();

const beschikkingenBij = (db: Kysely<Schema>, aanvraag: string) =>
  db.selectFrom('beschikking').select(['volgnummer', 'inhoud']).where('aanvraag', '=', aanvraag).execute();
const aanbiedingenBij = (db: Kysely<Schema>, aanvraag: string) =>
  db
    .selectFrom('aanbieding')
    .select(['volgnummer', 'verslagversie'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('volgnummer')
    .execute();
const inDeLijst = async (medewerker: typeof TARA, aanvraag: string) =>
  (await besluiten().lijst(medewerker)).besluiten.find((b) => b.aanvraag === aanvraag);

/** Een nieuwe versie van het verslag bij de melding, zoals een verwerkte correctie haar toevoegt (R-017). */
async function verstrekVersie(db: Kysely<Schema> | Transaction<Schema>, melding: string, versie: number) {
  const eerste = await db
    .selectFrom('verslagversie as v')
    .innerJoin('verslag', 'verslag.id', 'v.verslag')
    .select(['v.verslag', 'v.verstrekt_aan', 'v.verstrekt_door'])
    .where('verslag.melding', '=', melding)
    .executeTakeFirstOrThrow();
  await db
    .insertInto('verslagversie')
    .values({ ...eerste, versie, verstrekt_op: `2027-02-${10 + versie}T09:00:00.000Z` })
    .execute();
}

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
  it('opslaan, aanbieden, goedkeuren: de rijen, de afgeleide stand en de audit (GC-144)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden');

    const leeg = await voorbereiden().inzien(FATIMA, melding);
    const opgeslagen = await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    const aangeboden = await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    const inDeLijst = (await besluiten().lijst(TARA)).besluiten.filter((b) => b.aanvraag === aanvraag);
    const gezien = await besluiten().inzien(TARA, aanvraag);
    const getoetst = await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });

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
        zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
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

  it('AUD-071: stopt het product vóór de ingangsdatum, dan vervalt de aanbieding en krijgt de consulent een taak; een eerdere ingangsdatum kan', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);
    const taken = async () =>
      (await new TakenBekijken(new MeldingOpslag(databases), new Audittrail(databases)).voor(FATIMA)).taken.filter(
        (t) => t.melding === melding,
      );
    const dag = CONCEPT.ingangsdatum;
    const product = await wmoproduct(vd, 'begeleiding');
    const stopProduct = (laatste_dag: string | null) => product.wijzig({ laatste_dag });
    const stopAanbieder = (laatste_dag: string | null) =>
      vd.updateTable('aanbieder').set({ laatste_dag }).where('id', '=', 'aanbieder-vlietdorp').execute();

    try {
      // Op de laatste dag zelf kan hulp nog ingaan.
      await stopProduct(dag);
      expect((await inDeLijst(TARA, aanvraag))?.stand).toBe('wacht op vaststellen');
      expect(await taken()).toEqual([]);

      // De vroegste van het product en de aanbieder telt.
      await stopAanbieder('2027-02-10');
      expect(await fout(vaststellen().stelVast(TARA, aanvraag, V1))).toMatchObject({ reden: 'product beëindigd' });
      expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
      expect(await taken()).toMatchObject([{ soort: 'besluit opnieuw aanbieden', sinds: NU }]);
      expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({
        stand: 'aanbieding vervallen',
        vervallenDoor: 'product beëindigd',
        laatsteDag: '2027-02-10',
      });
      expect(await fout(voorbereiden().aanbieden(FATIMA, melding, V1))).toMatchObject({ reden: 'product beëindigd' });

      await voorbereiden().opslaan(FATIMA, melding, { ...CONCEPT, ingangsdatum: '2027-02-10' }, 1);
      const V2 = { ...V1, versie: 2 };
      expect(await voorbereiden().aanbieden(FATIMA, melding, V2)).toMatchObject({ stand: 'wacht op toets' });
      expect(await taken()).toEqual([]);
      await besluiten().keurGoed(TARA, aanvraag, V2);
      await vaststellen().stelVast(TARA, aanvraag, V2);
      // Hulp die is toegekend, loopt door: na het besluit verandert er niets.
      await stopAanbieder('2027-01-31');
      expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({
        stand: 'bekendgemaakt',
        vervallenDoor: null,
      });
      expect(await taken()).toEqual([]);
    } finally {
      await stopProduct(null);
      await stopAanbieder(null);
    }
  });

  it('wijzigt de gemeente de aanbieder of het product, dan vervalt de aanbieding en krijgt de consulent een taak; na het vaststellen niet meer (R-028, R-031)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const { eerst, wijzig } = await wmoproduct(vd, 'begeleiding');
    const taken = async () =>
      (await new TakenBekijken(new MeldingOpslag(databases), new Audittrail(databases)).voor(FATIMA)).taken
        .filter((t) => t.melding === melding)
        .map((t) => t.soort);
    const vastgelegd = () =>
      vd
        .selectFrom('aanbieding')
        .select(['volgnummer', 'aanbieder', 'categorie', 'code'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute();
    const naam = 'Aanbieder Proef (synthetisch)';
    // Een aanbieder met een product blijft staan (migratie 0119): een volgende run vindt hem al.
    await vd
      .insertInto('aanbieder')
      .values({ id: 'aanbieder-proef', naam, agb_code: '00000097' })
      .onConflict((oc) => oc.doNothing())
      .execute();

    try {
      await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
      expect(await voorbereiden().aanbieden(FATIMA, melding, { ...V1, aanbod: eerst })).toMatchObject({
        aanbod: { ...eerst, naam: 'Aanbieder Vlietdorp (synthetisch)' },
      });
      await besluiten().keurGoed(TARA, aanvraag, V1);
      expect(await vastgelegd()).toEqual([{ volgnummer: 1, ...eerst }]);

      await wijzig({ aanbieder: 'aanbieder-proef' });
      expect(await fout(vaststellen().stelVast(TARA, aanvraag, V1))).toMatchObject({ reden: 'aanbod veranderd' });
      expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
      expect(await taken()).toEqual(['besluit opnieuw aanbieden']);
      expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({
        stand: 'aanbieding vervallen',
        vervallenDoor: 'aanbod veranderd',
        aanbod: { aanbieder: 'aanbieder-proef', naam },
      });

      await wijzig();
      expect((await inDeLijst(TARA, aanvraag))?.stand).toBe('wacht op vaststellen');
      expect(await taken()).toEqual([]);

      await wijzig({ code: 'PROEF' });
      expect(await taken()).toEqual(['besluit opnieuw aanbieden']);
      const V2 = { ...V1, versie: 2 };
      await voorbereiden().aanbieden(FATIMA, melding, V1);
      expect(await taken()).toEqual([]);
      await besluiten().keurGoed(TARA, aanvraag, V2);
      await vaststellen().stelVast(TARA, aanvraag, V2);

      // Vastgesteld en nog niet verstuurd: een wijziging raakt het besluit niet meer.
      await wijzig();
      expect(await taken()).toEqual(['besluit versturen']);
      expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({ aanbod: { ...eerst, code: 'PROEF' } });
      await perPost().legVerzendingVast(FATIMA, melding, '2027-02-16');
      expect(await toewijzingenBij(vd, aanvraag)).toMatchObject([{ ...eerst, code: 'PROEF' }]);
    } finally {
      await wijzig();
    }
  });

  it('een aanbieding van vóór migratie 0118 volgt het aanbod van nu, zonder taak (R-028)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await vd
      .updateTable('aanbieding')
      .set({ aanbieder: null, categorie: null, code: null })
      .where('aanvraag', '=', aanvraag)
      .execute();
    const { wijzig } = await wmoproduct(vd, 'begeleiding');
    try {
      await wijzig({ code: 'PROEF' });
      expect((await inDeLijst(TARA, aanvraag))?.stand).toBe('wacht op toets');
      const { taken } = await new TakenBekijken(new MeldingOpslag(databases), new Audittrail(databases)).voor(FATIMA);
      expect(taken.filter((t) => t.melding === melding)).toEqual([]);
    } finally {
      await wijzig();
    }
  });

  it('AUD-016: wijzigt de gemeente de ondertekening, dan vervalt de aanbieding en krijgt de consulent een taak; teruggezet geldt ze weer', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    const vooraf = await aantalAangeboden(vd, 'wmo');
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    expect(await aantalAangeboden(vd, 'wmo')).toBe(vooraf + 1);
    await besluiten().keurGoed(TARA, aanvraag, V1);
    const opslag = new MeldingOpslag(databases);
    const taken = async () =>
      (await new TakenBekijken(opslag, new Audittrail(databases)).voor(FATIMA)).taken.filter(
        (t) => t.melding === melding,
      );
    const eerst = await leesOndertekening(vd, 'wmo');
    const stelIn = (mandaatbesluit: string | null) => zetOndertekening(vd, 'wmo', { ...eerst, mandaatbesluit });
    expect(await taken()).toEqual([]);

    try {
      await stelIn('Mandaatbesluit Vlietdorp 2027 (synthetisch)');
      expect(await fout(vaststellen().stelVast(TARA, aanvraag, V1))).toMatchObject({ reden: 'inrichting veranderd' });
      expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
      const [taak, ...meer] = await taken();
      expect(meer).toEqual([]);
      expect(taak).toMatchObject({ soort: 'besluit opnieuw aanbieden', sinds: NU });
      const zaak = await new MeldingInzien(
        opslag,
        new Audittrail(databases),
        () => kalenderdatum('2027-02-15'),
        opslag,
      ).inzien(FATIMA, melding);
      expect(zaak.taken).toMatchObject([{ id: taak?.id, soort: 'besluit opnieuw aanbieden', status: 'open' }]);

      await stelIn(eerst.mandaatbesluit);
      expect(await taken()).toEqual([]);
      expect((await inDeLijst(TARA, aanvraag))?.stand).toBe('wacht op vaststellen');

      await stelIn('Mandaatbesluit Vlietdorp 2027 (synthetisch)');
      expect(await voorbereiden().aanbieden(FATIMA, melding, V1)).toMatchObject({
        stand: 'wacht op toets',
        concept: { versie: 2 },
      });
      // Alleen de laatste aanbieding wacht.
      expect(await aantalAangeboden(vd, 'wmo')).toBe(vooraf + 1);
      expect(await taken()).toEqual([]);
    } finally {
      await stelIn(eerst.mandaatbesluit);
    }
    // De nieuwe aanbieding ging uit van 2027, dus nu vervalt die; intrekken haalt ook deze taak weg.
    expect(await taken()).toMatchObject([{ soort: 'besluit opnieuw aanbieden' }]);
    await intrekken().trekIn(FATIMA, melding, INTREKKING);
    expect(await taken()).toEqual([]);
    expect(await aantalAangeboden(vd, 'wmo')).toBe(vooraf);
  });

  it('AUD-020: de laatste aanbieding bepaalt de taak, ook bij opslaan en herverdelen', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const opslag = new MeldingOpslag(databases);
    const audit = new Audittrail(databases);
    const lijst = new WerkvoorraadBekijken(opslag, audit, () => kalenderdatum('2027-02-09'));
    const detail = new MeldingInzien(opslag, audit, () => kalenderdatum('2027-02-09'), opslag);
    const taken = new TakenBekijken(opslag, audit);
    const ander = { ...FATIMA, id: id('andere-consulent') };
    async function controle(open: boolean, wie = FATIMA) {
      const regel = (await lijst.voor(wie)).meldingen.find((m) => m.id === melding);
      const werk = (await taken.voor(wie)).taken.filter((t) => t.melding === melding);
      const zaak = (await detail.inzien(wie, melding)).taken;
      expect(regel).toBeDefined();
      expect(regel?.taken).toEqual(open ? ['besluit teruggestuurd'] : []);
      expect(werk).toHaveLength(open ? 1 : 0);
      expect(zaak).toHaveLength(werk.length);
      expect(JSON.stringify({ regel, werk, zaak })).not.toContain('Synthetische reden');
      if (open) {
        expect(werk[0]).toMatchObject({ soort: 'besluit teruggestuurd', sinds: NU });
        expect(zaak[0]).toMatchObject({
          id: werk[0]?.id,
          soort: 'besluit teruggestuurd',
          status: 'open',
          eigenaar: wie.id,
        });
      }
      return werk[0]?.id;
    }
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await controle(false);
    await besluiten().stuurTerug(TARA, aanvraag, { versie: 1, verslagversie: 1, reden: 'Synthetische reden' });
    const eerste = await controle(true);
    await expect(detail.inzien(IRIS, melding)).rejects.toBeInstanceOf(MeldingNietGevonden);
    await expect(detail.inzien(TARA, melding)).rejects.toBeInstanceOf(MeldingNietGevonden);
    await voorbereiden().opslaan(FATIMA, melding, { ...CONCEPT, motivering: CONCEPT.motivering + ' Andere tekst.' }, 1);
    expect(await controle(true)).toBe(eerste);
    await vd.updateTable('melding').set({ toegewezen_aan: ander.id }).where('id', '=', melding).execute();
    expect((await taken.voor(FATIMA)).taken.some((t) => t.melding === melding)).toBe(false);
    expect((await lijst.voor(FATIMA)).meldingen.some((m) => m.id === melding)).toBe(false);
    await expect(detail.inzien(FATIMA, melding)).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(await controle(true, ander)).toBe(eerste);
    await voorbereiden().aanbieden(ander, melding, { versie: 2, verslagversie: 1 });
    await controle(false, ander);
    await besluiten().stuurTerug(TARA, aanvraag, { versie: 2, verslagversie: 1, reden: 'Synthetische reden' });
    expect(await controle(true, ander)).not.toBe(eerste);
  });

  it('AUD-065: op wie een zaak wacht, in de eigen lijst en in die van het team, en daarna de lijst met afgeronde zaken', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    const opslag = new MeldingOpslag(databases);
    const wachtOp = async () => {
      const eigen = (await opslag.toegewezenAan(vlietdorp, FATIMA.id)).find((m) => m.id === melding);
      const team = (await opslag.bijTeams(vlietdorp, ['standaard'])).find((m) => m.id === melding);
      if (eigen === undefined || team === undefined) throw new Error('De melding staat niet in beide lijsten');
      const vandaag = kalenderdatum(NU.slice(0, 10));
      expect(wachtOpBij(team, vandaag)).toBe(wachtOpBij(eigen, vandaag));
      return wachtOpBij(eigen, vandaag);
    };
    const afgerond = async (consulent: string, vanaf: string) =>
      (await opslag.afgerondeVan(vlietdorp, consulent, kalenderdatum(vanaf))).filter((z) => z.id === melding);

    expect(await wachtOp()).toBe('consulent');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    expect(await wachtOp()).toBe('consulent');
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    expect(await wachtOp()).toBe('toetser');
    await besluiten().keurGoed(TARA, aanvraag, V1);
    expect(await wachtOp()).toBe('besluitvormer');
    // Een nieuw verslag laat de aanbieding vervallen (GC-192): dan is het weer aan de consulent.
    await verstrekVersie(vd, melding, 2);
    expect(await wachtOp()).toBe('consulent');
    const V2 = { versie: 2, verslagversie: 2 };
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 2 });
    await besluiten().stuurTerug(TARA, aanvraag, { ...V2, reden: 'Synthetische reden' });
    expect(await wachtOp()).toBe('consulent');
    await voorbereiden().opslaan(FATIMA, melding, { ...CONCEPT, motivering: `${CONCEPT.motivering} Aangevuld.` }, 2);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 3, verslagversie: 2 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 3, verslagversie: 2 });
    expect(await afgerond(FATIMA.id, '2027-01-01')).toEqual([]);
    await vaststellen().stelVast(TARA, aanvraag, { versie: 3, verslagversie: 2 });

    expect(await afgerond(FATIMA.id, '2027-02-15')).toEqual([
      {
        id: melding,
        zaaknummer: expect.any(String),
        meldingsdatum: '2027-01-11',
        afgerondOp: '2027-02-15',
        wijze: 'besluit bekendgemaakt',
      },
    ]);
    expect(await afgerond(FATIMA.id, '2027-02-16')).toEqual([]);
    expect(await afgerond(TARA.id, '2027-02-15')).toEqual([]);
  });

  it('AUD-065: per post telt de dag van verzending, en bij intrekken de dag van vastleggen', async () => {
    const opslag = new MeldingOpslag(databases);
    const postzaak = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const ingetrokken = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const afgerond = async () =>
      (await opslag.afgerondeVan(vlietdorp, FATIMA.id, kalenderdatum('2027-02-01')))
        .filter((z) => [postzaak.melding, ingetrokken.melding].includes(z.id))
        .map((z) => [z.id, z.afgerondOp, z.wijze]);

    await voorbereiden().opslaan(FATIMA, postzaak.melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, postzaak.melding, V1);
    await besluiten().keurGoed(TARA, postzaak.aanvraag, V1);
    await vaststellen().stelVast(TARA, postzaak.aanvraag, V1);
    expect(await afgerond()).toEqual([]);
    await perPost().legVerzendingVast(FATIMA, postzaak.melding, '2027-02-17');
    await intrekken().trekIn(FATIMA, ingetrokken.melding, INTREKKING);

    expect((await afgerond()).sort()).toEqual(
      [
        [postzaak.melding, '2027-02-17', 'besluit bekendgemaakt'],
        [ingetrokken.melding, '2027-02-15', 'aanvraag ingetrokken'],
      ].sort(),
    );
  });

  it('terugsturen met een reden, een nieuwe versie, opnieuw aanbieden; elke versie blijft een rij (GC-148)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });

    await besluiten().stuurTerug(TARA, aanvraag, {
      versie: 1,
      verslagversie: 1,
      reden: 'Synthetisch: de einddatum ontbreekt',
    });
    const gezien = await voorbereiden().inzien(FATIMA, melding);
    await voorbereiden().opslaan(
      FATIMA,
      melding,
      {
        ...CONCEPT,
        motivering: `${CONCEPT.motivering} Tot en met 31 augustus.`,
      },
      1,
    );
    const opnieuw = await voorbereiden().aanbieden(FATIMA, melding, { versie: 2, verslagversie: 1 });

    expect(gezien).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'Synthetisch: de einddatum ontbreekt' },
    });
    expect(opnieuw).toMatchObject({ stand: 'wacht op toets', concept: { versie: 2 } });
    expect(await voorbereiden().momenten(FATIMA, melding)).toEqual([
      { dag: '2027-02-09', soort: 'aangeboden' },
      { dag: '2027-02-09', soort: 'teruggestuurd' },
      { dag: '2027-02-09', soort: 'aangeboden' },
    ]);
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

  it('de raadpleging door de toetser is naar de cliënt te herleiden (R-024, ADR-0036) (GC-150)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().inzien(TARA, aanvraag);

    const sporen = await new RaadplegingenOpslag(databases).binnen(vlietdorp, (opslag) => opslag.sporenVan(persoon));

    expect(
      sporen
        .filter((s) => s.objecttype === 'beschikking' && s.actor === TARA.id)
        .map((s) => `${s.handeling} ${s.doel}`),
    ).toEqual(['raadplegen besluit toetsen']);
    expect(sporen.filter((s) => s.objecttype === 'beschikking').every((s) => s.melding?.id === melding)).toBe(true);
  });

  it('AUD-022: de toetser ziet hoeveel correctieverzoeken bij deze zaak nog openstaan (GC-221)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const ander = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    const vraagCorrectie = async (zaak: string, van: string) => {
      const verzoek = randomUUID();
      const { id: verslag } = await vd
        .selectFrom('verslag')
        .select('id')
        .where('melding', '=', zaak)
        .executeTakeFirstOrThrow();
      await vd
        .insertInto('correctieverzoek')
        .values({
          id: verzoek,
          verslag,
          versie: 1,
          persoon: van,
          tekst: 'Synthetisch: dit klopt niet.',
          ingediend_op: '2027-02-10T09:00:00.000Z',
        })
        .execute();
      return { verzoek, verslag };
    };
    const { verzoek, verslag } = await vraagCorrectie(melding, persoon);
    await vraagCorrectie(melding, persoon);
    await vraagCorrectie(ander.melding, ander.persoon);

    const besluit = await besluiten().inzien(TARA, aanvraag);
    expect(besluit.openCorrectieverzoeken).toBe(2);
    expect(JSON.stringify(besluit)).not.toContain('dit klopt niet');

    await vd
      .insertInto('correctieafhandeling')
      .values({
        correctieverzoek: verzoek,
        verslag,
        uitkomst: 'niet overgenomen',
        nieuwe_versie: null,
        uitleg: 'Synthetische uitleg.',
        afgehandeld_door: FATIMA.id,
        tijdstip: '2027-02-10T10:00:00.000Z',
      })
      .execute();
    expect((await besluiten().inzien(TARA, aanvraag)).openCorrectieverzoeken).toBe(1);
  });

  it('een toetser van Heuvelstad: niet gevonden, de auditregel in Heuvelstad, niets in Vlietdorp', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    const vreemd = { ...TARA, gemeente: heuvelstad };

    expect(await fout(besluiten().inzien(vreemd, aanvraag))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(besluiten().keurGoed(vreemd, aanvraag, { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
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
  it('na het aanbieden wacht de beschikking op vaststellen; toetsen wordt geweigerd (GC-145)', async () => {
    const { melding, aanvraag } = await maakZaak(hs, IRIS.id, 'begeleiding');
    const toetser = { ...HANNA, rollen: [...HANNA.rollen, 'toetser'] };

    await voorbereiden().opslaan(
      IRIS,
      melding,
      {
        ...CONCEPT,
        omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
      },
      null,
    );
    const aangeboden = await voorbereiden().aanbieden(IRIS, melding, { versie: 1, verslagversie: 1 });
    const f = await fout(besluiten().keurGoed(toetser, aanvraag, { versie: 1, verslagversie: 1 }));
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

describe('wie voorbereidde, stelt niet vast (R-030, AUD-032; migratie 0067)', () => {
  it('wie een versie van het verslag verstrekte of het concept ervan opsloeg: eigen zaak; toegestaan door de gemeente: wel (GC-223)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden');
    await stemIn(vd, persoon);
    const { id: verslag } = await vd
      .selectFrom('verslag')
      .select('id')
      .where('melding', '=', melding)
      .executeTakeFirstOrThrow();
    await vd
      .insertInto('verslagconcept')
      .values({ verslag, bijgewerkt: '2027-02-02T09:00:00.000Z', bijgewerkt_door: TARA.id })
      .execute();
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);

    expect(await fout(vaststellen().stelVast(TARA, aanvraag, V1))).toMatchObject({ reden: 'eigen zaak' });
    // Fatima verstrekte versie 1 van het verslag en schreef het concept; ook met de rol besluitvormer stelt zij niet vast.
    const FATIMA_MET_TWEE_ROLLEN = { ...FATIMA, rollen: ['consulent', 'besluitvormer'] };
    expect(await fout(vaststellen().stelVast(FATIMA_MET_TWEE_ROLLEN, aanvraag, V1))).toMatchObject({
      reden: 'eigen zaak',
    });
    expect(await beschikkingenBij(vd, aanvraag)).toEqual([]);
    expect((await auditOp(vd, aanvraag)).at(-1)).toMatchObject({ handeling: 'vaststellen en bekendmaken geweigerd' });

    const sta = (mag: boolean) =>
      vd.insertInto('controle').values({ controle: 'andere-vaststeller', aan: !mag }).execute();
    await sta(true);
    try {
      await vaststellen().stelVast(TARA, aanvraag, V1);
    } finally {
      await sta(false);
    }
    expect(await beschikkingenBij(vd, aanvraag)).toHaveLength(1);
  });
});

describe('een nieuwe versie van het verslag na het aanbieden (ADR-0037, aanvulling 2026-12-23)', () => {
  it('na de goedkeuring: geweigerd, niets geschreven, niet in de lijst; opnieuw aanbieden geeft één beschikking op versie 2 (GC-192)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);
    expect(await inDeLijst(TARA, aanvraag)).toMatchObject({ stand: 'wacht op vaststellen' });
    await verstrekVersie(vd, melding, 2);

    expect(await fout(vaststellen().stelVast(TARA, aanvraag, V1))).toMatchObject({ reden: 'verslag veranderd' });

    expect((await auditOp(vd, aanvraag)).at(-1)).toEqual({
      actor: TARA.id,
      handeling: 'vaststellen en bekendmaken geweigerd',
      objecttype: 'beschikking',
      doel: 'besluit nemen',
    });
    expect(await beschikkingenBij(vd, aanvraag)).toEqual([]);
    expect(await berichtenBij(vd, melding)).toEqual([]);
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
    expect(await statusVan(vd, melding)).toBe('in behandeling');
    expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
    expect(await fout(besluiten().inzien(TARA, aanvraag))).toBeInstanceOf(MeldingNietGevonden);
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({ stand: 'aanbieding vervallen' });

    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 2 });
    expect(await aanbiedingenBij(vd, aanvraag)).toEqual([
      { volgnummer: 1, verslagversie: 1 },
      { volgnummer: 2, verslagversie: 2 },
    ]);
    const V2 = { versie: 2, verslagversie: 2 };
    expect(await fout(vaststellen().stelVast(TARA, aanvraag, V2))).toMatchObject({ reden: 'toets ontbreekt' });
    await besluiten().keurGoed(TARA, aanvraag, V2);
    await vaststellen().stelVast(TARA, aanvraag, V2);

    expect(await beschikkingenBij(vd, aanvraag)).toMatchObject([
      { volgnummer: 2, inhoud: { verslag: { versie: 2 }, motivering: CONCEPT.motivering } },
    ]);
    const toewijzingen = await toewijzingenBij(vd, aanvraag);
    expect(toewijzingen).toHaveLength(1);
    expect(await uitgaandBij(vd, toewijzingen[0]?.id ?? '')).toHaveLength(1);
    expect((await berichtenBij(vd, melding)).map((b) => b.soort)).toEqual(['beschikking']);

    // Een correctie na het bekendmaken verandert de beschikking niet.
    const vastgesteld = await beschikkingenBij(vd, aanvraag);
    await verstrekVersie(vd, melding, 3);
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({ stand: 'bekendgemaakt' });
    expect(await beschikkingenBij(vd, aanvraag)).toEqual(vastgesteld);
  });

  it('zonder toets in Heuvelstad vervalt de aanbieding ook (GC-193)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(hs, IRIS.id, 'begeleiding');
    await stemIn(hs, persoon);
    await voorbereiden().opslaan(IRIS, melding, CONCEPT, null);
    await voorbereiden().aanbieden(IRIS, melding, V1);
    await verstrekVersie(hs, melding, 2);

    expect(await fout(vaststellen().stelVast(HANNA, aanvraag, V1))).toMatchObject({ reden: 'verslag veranderd' });
    expect(await beschikkingenBij(hs, aanvraag)).toEqual([]);
    expect(await voorbereiden().aanbieden(IRIS, melding, { versie: 1, verslagversie: 2 })).toMatchObject({
      stand: 'wacht op vaststellen',
    });
  });

  it('zonder verslag: aanbieden legt 0 vast; een rij van vóór migratie 0054 (null) telt als vervallen (GC-194)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await vd
      .deleteFrom('verslagversie')
      .where('verslag', 'in', (eb) => eb.selectFrom('verslag').select('id').where('melding', '=', melding))
      .execute();
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: null });
    expect(await aanbiedingenBij(vd, aanvraag)).toEqual([{ volgnummer: 1, verslagversie: 0 }]);
    expect(await inDeLijst(TARA, aanvraag)).toMatchObject({ stand: 'wacht op toets' });

    await sql`update aanbieding set verslagversie = null where aanvraag = ${aanvraag}`.execute(vd);
    expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({ stand: 'aanbieding vervallen' });
  });
});

describe('twee tegelijk (ADR-0033)', () => {
  it('AUD-021: bij gelijktijdige eerste opslag wint één besluitconcept', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const resultaten = await Promise.allSettled(
      ['A', 'B'].map((motivering) => voorbereiden().opslaan(FATIMA, melding, { ...CONCEPT, motivering }, null)),
    );
    expect(resultaten.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultaten.find((r) => r.status === 'rejected')).toMatchObject({ reason: { reden: 'concept veranderd' } });
    expect((await auditOp(vd, aanvraag)).filter((r) => r.handeling.endsWith('geweigerd'))).toHaveLength(1);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, 1);
    await expect(voorbereiden().opslaan(FATIMA, melding, { ...CONCEPT, motivering: 'C' }, 1)).rejects.toMatchObject({
      reden: 'concept veranderd',
    });
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({
      concept: { versie: 2, motivering: CONCEPT.motivering },
    });
  });

  it('een correctie wordt verwerkt terwijl de besluitvormer vaststelt: die wacht en krijgt 409 verslag veranderd (GC-192)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await verstrekVersie(trx, melding, 2);
      },
      () => vaststellen().stelVast(TARA, aanvraag, V1),
    );

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'verslag veranderd' });
    expect(await beschikkingenBij(vd, aanvraag)).toEqual([]);
    expect((await auditOp(vd, aanvraag)).at(-1)?.handeling).toBe('vaststellen en bekendmaken geweigerd');
  });

  it('twee keer aanbieden: de tweede wacht, ziet de eerste en krijgt 409 al aangeboden, met een auditregel', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('aanbieding')
          .values({ aanvraag, volgnummer: 1, verslagversie: 1, aangeboden_door: FATIMA.id, aangeboden_op: NU })
          .execute();
      },
      () => voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 }),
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
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });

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
      () => besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 }),
    );

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'niet in deze stand' });
    expect(await vd.selectFrom('toets').select('aanvraag').where('aanvraag', '=', aanvraag).execute()).toEqual([]);
    expect((await auditOp(vd, aanvraag)).at(-1)).toMatchObject({ actor: TARA.id, handeling: 'toetsen geweigerd' });
  });
});

describe('vaststellen en bekendmaken (R-030)', () => {
  it('GC-151 in Vlietdorp: de beschikking, het bericht, afgerond en één auditregel in één transactie', async () => {
    const { melding, aanvraag, persoon, bsn } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });

    const antwoord = await vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 });

    expect(antwoord).toEqual({
      aanvraag,
      melding,
      zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
      stand: 'bekendgemaakt',
      dagtekening: '2027-02-15',
      bekendgemaaktOp: BEKENDMAKEN,
      uitersteDatum: '2027-02-22',
      binnenBeslistermijn: true,
    });
    const rij = await vd
      .selectFrom('beschikking')
      .selectAll()
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(rij).toMatchObject({
      volgnummer: 1,
      sjabloonversie: '2026-12',
      toets: 'altijd',
      dagtekening: '2027-02-15',
      vastgesteld_door: TARA.id,
      programmaversie: 'proefversie',
      rol: 'besluitvormer',
      inhoud: {
        dagtekening: '2027-02-15',
        aanvraagdatum: '2027-02-08',
        voorziening: { naam: 'hulp bij het huishouden' },
        motivering: CONCEPT.motivering,
        namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
        verslag: { versie: 1 },
      },
    });
    const berichten = await berichtenBij(vd, melding);
    expect(berichten).toHaveLength(1);
    expect(berichten[0]).toMatchObject({
      persoon,
      soort: 'beschikking',
      bezwaar_tot: '2027-03-30',
      inhoud: { ...(rij.inhoud as object), bezwaarTot: '2027-03-30' },
    });
    expect(new Date(berichten[0]?.toegankelijk_op ?? 0).toISOString()).toBe(BEKENDMAKEN);
    // Geen kenmerk van een medewerker in de tekst (GC-156).
    expect(JSON.stringify(berichten[0]?.inhoud)).not.toContain(run);
    expect(await statusVan(vd, melding)).toBe('afgerond');
    expect((await auditOp(vd, aanvraag)).at(-1)).toEqual({
      actor: TARA.id,
      handeling: 'vaststellen en bekendmaken',
      objecttype: 'beschikking',
      doel: 'besluit nemen',
    });
    expect((await auditOp(vd, aanvraag)).filter((a) => a.handeling.startsWith('vaststellen'))).toHaveLength(1);

    // R-031, GC-158: in dezelfde transactie één toewijzing met een nummer uit de reeks, voor het product en de
    // aanbieder van Vlietdorp, met de datums en de omvang uit de beschikking.
    const toewijzingen = await toewijzingenBij(vd, aanvraag);
    expect(toewijzingen).toHaveLength(1);
    const toewijzing = toewijzingen[0];
    if (toewijzing === undefined) throw new Error('geen toewijzing');
    expect(toewijzing).toMatchObject({
      melding,
      aanbieder: 'aanbieder-vlietdorp',
      categorie: '01',
      code: 'VH01',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang_volume: 3,
      omvang_eenheid: 'uur',
      omvang_frequentie: 'per week',
      niet_via_berichtenverkeer: false,
      reden_niet_via_berichtenverkeer: null,
    });
    expect(new Date(toewijzing.toegewezen_op).toISOString()).toBe(BEKENDMAKEN);
    expect(toewijzing.toewijzingsnummer).toBeGreaterThan(0);
    // Eén WMO301 in de wachtrij, met de dagtekening van het bekendmaken.
    const uitgaand = await uitgaandBij(vd, toewijzing.id);
    expect(uitgaand).toHaveLength(1);
    expect(uitgaand[0]).toMatchObject({ soort: 'WMO301', dagtekening: '2027-02-15', aanleiding: 'bekendmaking' });
    expect(uitgaand[0]?.identificatie).toMatch(/^[0-9]{1,10}$/);
    // GC-161: de XML is geldig tegen de XSD en noemt de gemeente, de aanbieder, de cliënt uit de BRP en het product.
    const xml = uitgaand[0]?.inhoud ?? '';
    expect(xsd.metGeldigDocument('WMO301', xml, () => true)).toEqual({ geldig: true, uitkomst: true });
    for (const deel of [
      '<Afzender>0518</Afzender>',
      '<Ontvanger>00000001</Ontvanger>',
      `<iwmo:Identificatie>${uitgaand[0]?.identificatie}</iwmo:Identificatie><iwmo:Dagtekening>2027-02-15</iwmo:Dagtekening>`,
      `<Bsn>${bsn}</Bsn>`,
      '<iwmo:Achternaam>Voorbeeld</iwmo:Achternaam><iwmo:Voorvoegsel>van</iwmo:Voorvoegsel>',
      '<iwmo:Huisnummer>12</iwmo:Huisnummer><iwmo:Huisletter>B</iwmo:Huisletter>',
      `<ToewijzingNummer>${toewijzing.toewijzingsnummer}</ToewijzingNummer>`,
      '<iwmo:Categorie>01</iwmo:Categorie><iwmo:Code>VH01</iwmo:Code>',
      '<Toewijzingsdatum>2027-02-15</Toewijzingsdatum><Toewijzingstijd>11:00:00</Toewijzingstijd>',
      '<Ingangsdatum>2027-03-01</Ingangsdatum><Einddatum>2027-08-31</Einddatum>',
      '<iwmo:Volume>3</iwmo:Volume>',
    ]) {
      expect(xml).toContain(deel);
    }
    // Niets uit de motivering, en geen kenmerk van een medewerker.
    expect(xml).not.toContain('motivering');
    expect(xml).not.toContain(run);
    // De app-rol schreef de XML en leest haar niet terug (ADR-0038, optie 3A); de andere kolommen wel.
    const app = databases.voor(vlietdorp);
    expect(
      String(
        await fout(
          app.selectFrom('uitgaand_bericht').select('inhoud').where('toewijzing', '=', toewijzing.id).execute(),
        ),
      ),
    ).toMatch(/permission denied/);
    expect(
      await app
        .selectFrom('uitgaand_bericht')
        .select(['soort', 'aanleiding'])
        .where('toewijzing', '=', toewijzing.id)
        .execute(),
    ).toEqual([{ soort: 'WMO301', aanleiding: 'bekendmaking' }]);
    // Precies één auditregel voor de toewijzing: de systeemactor, met het doel `levering door aanbieder`.
    expect(
      await vd
        .selectFrom('audit')
        .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
        .where('object_id', '=', toewijzing.id)
        .execute(),
    ).toEqual([
      {
        actor: 'ketenverzender',
        actortype: 'systeem',
        handeling: 'toewijzen',
        objecttype: 'toewijzing',
        doel: 'levering door aanbieder',
      },
    ]);
    // Het BSN staat in geen enkele auditregel.
    expect(
      await vd
        .selectFrom('audit')
        .select('id')
        .where(sql<boolean>`audit::text like ${`%${bsn}%`}`)
        .execute(),
    ).toEqual([]);
    // De lijst en de consulent zien de nieuwe stand.
    expect((await besluiten().lijst(TARA)).besluiten.find((b) => b.aanvraag === aanvraag)).toBeUndefined();
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({ stand: 'bekendgemaakt' });
    expect(await voorbereiden().momenten(FATIMA, melding, kalenderdatum('2027-02-15'))).toEqual([
      { dag: '2027-02-09', soort: 'aangeboden' },
      { dag: '2027-02-09', soort: 'goedgekeurd' },
      { dag: '2027-02-15', soort: 'bekendgemaakt' },
    ]);
    // Wat "mijn zaak" in het portaal over het besluit toont (R-030), uit de rij zelf.
    const opslag = new AanvraagOpslag(databases);
    expect(await opslag.binnen(vlietdorp, (o) => o.vaststelling(aanvraag))).toEqual({
      dagtekening: '2027-02-15',
      kanaal: 'portaal',
      bekendgemaaktOp: '2027-02-15',
    });
    const { aanvraag: zonderBesluit } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    expect(await opslag.binnen(vlietdorp, (o) => o.vaststelling(zonderBesluit))).toBeUndefined();
    // Een tweede keer: al bekendgemaakt, en niets erbij.
    const tweede = await fout(vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }));
    expect(tweede).toBeInstanceOf(StandVeranderd);
    expect(tweede).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(await berichtenBij(vd, melding)).toHaveLength(1);
    expect(await toewijzingenBij(vd, aanvraag)).toHaveLength(1);
    expect(await uitgaandBij(vd, toewijzing.id)).toHaveLength(1);
  });

  it('R-031: een cliënt zonder BSN: aanbieden geeft 422; met "niet via het berichtenverkeer" een toewijzing zonder bericht (GC-160)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding', false);
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);

    const zonderBsn = await fout(voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 }));

    expect(zonderBsn).toBeInstanceOf(BeschikkingGeweigerd);
    expect(zonderBsn).toMatchObject({ reden: 'cliënt zonder BSN' });
    expect(await aanbiedingenBij(vd, aanvraag)).toEqual([]);

    // De consulent zet "niet via het berichtenverkeer" met een reden: een nieuwe versie, opnieuw aanbieden en toetsen.
    await voorbereiden().opslaan(
      FATIMA,
      melding,
      {
        ...CONCEPT,
        nietViaBerichtenverkeer: true,
        redenNietViaBerichtenverkeer: 'Synthetische reden.',
      },
      1,
    );
    expect(
      await vd
        .selectFrom('conceptbeschikking')
        .select(['volgnummer', 'niet_via_berichtenverkeer', 'reden_niet_via_berichtenverkeer'])
        .where('aanvraag', '=', aanvraag)
        .orderBy('volgnummer')
        .execute(),
    ).toEqual([
      { volgnummer: 1, niet_via_berichtenverkeer: false, reden_niet_via_berichtenverkeer: null },
      { volgnummer: 2, niet_via_berichtenverkeer: true, reden_niet_via_berichtenverkeer: 'Synthetische reden.' },
    ]);
    expect((await auditOp(vd, aanvraag)).map((a) => a.handeling)).toContain('niet via het berichtenverkeer');
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 2, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 2, verslagversie: 1 });

    await vaststellen().stelVast(TARA, aanvraag, { versie: 2, verslagversie: 1 });

    const toewijzingen = await toewijzingenBij(vd, aanvraag);
    expect(toewijzingen).toMatchObject([
      {
        categorie: '02',
        code: 'VB01',
        niet_via_berichtenverkeer: true,
        reden_niet_via_berichtenverkeer: 'Synthetische reden.',
      },
    ]);
    expect(await uitgaandBij(vd, toewijzingen[0]?.id ?? '')).toEqual([]);
    expect(await berichtenBij(vd, melding)).toHaveLength(1);
    expect(await statusVan(vd, melding)).toBe('afgerond');
  });

  it('AUD-024: wordt de straatnaam na het aanbieden te lang voor het bericht, dan geeft vaststellen 422 met een auditregel (GC-220)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });
    const verhuisd: Brp = { bevraag: async () => ({ ...VERZONNEN, straat: 'S'.repeat(25) }) };
    const bericht = new IwmoBerichten(xsd);
    const naVerhuizing = new BeschikkingVaststellen(
      new AanvraagOpslag(databases),
      () => BEKENDMAKEN,
      randomUUID,
      'proefversie',
      verhuisd,
      bericht,
    );

    const geweigerd = await fout(naVerhuizing.stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }));

    expect(geweigerd).toBeInstanceOf(BeschikkingGeweigerd);
    expect(geweigerd).toMatchObject({ reden: 'bericht niet geldig' });
    expect(await beschikkingenBij(vd, aanvraag)).toEqual([]);
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
    expect(await statusVan(vd, melding)).toBe('in behandeling');
    expect((await auditOp(vd, aanvraag)).at(-1)).toEqual({
      actor: TARA.id,
      handeling: 'vaststellen en bekendmaken geweigerd',
      objecttype: 'beschikking',
      doel: 'besluit nemen',
    });
  });

  it('GC-144, GC-153: zonder goedkeuring 422, zonder de rol GeenRol; elk met een auditregel, niets geschreven', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });

    const zonderToets = await fout(vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }));
    const zonderRol = await fout(vaststellen().stelVast(FATIMA, aanvraag, { versie: 1, verslagversie: 1 }));

    expect(zonderToets).toBeInstanceOf(BeschikkingGeweigerd);
    expect(zonderToets).toMatchObject({ reden: 'toets ontbreekt' });
    expect(zonderRol).toBeInstanceOf(GeenRol);
    expect(await vd.selectFrom('beschikking').select('aanvraag').where('aanvraag', '=', aanvraag).execute()).toEqual(
      [],
    );
    expect(await berichtenBij(vd, melding)).toEqual([]);
    expect(await statusVan(vd, melding)).toBe('in behandeling');
    expect((await auditOp(vd, aanvraag)).slice(-2)).toEqual([
      {
        actor: TARA.id,
        handeling: 'vaststellen en bekendmaken geweigerd',
        objecttype: 'beschikking',
        doel: 'besluit nemen',
      },
      {
        actor: FATIMA.id,
        handeling: 'vaststellen en bekendmaken geweigerd',
        objecttype: 'beschikking',
        doel: 'besluit nemen',
      },
    ]);
  });

  it('GC-145 in Heuvelstad: zonder toets vaststellen; de beschikking bewaart de instelling `nooit`', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(hs, IRIS.id, 'begeleiding');
    await stemIn(hs, persoon);
    await voorbereiden().opslaan(IRIS, melding, CONCEPT, null);
    await voorbereiden().aanbieden(IRIS, melding, { versie: 1, verslagversie: 1 });

    // Een besluitvormer van Vlietdorp vindt de aanvraag van Heuvelstad niet.
    expect(await fout(vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(await statusVan(hs, melding)).toBe('in behandeling');

    await vaststellen().stelVast(HANNA, aanvraag, { versie: 1, verslagversie: 1 });

    const rij = await hs
      .selectFrom('beschikking')
      .select(['toets', 'inhoud'])
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(rij).toMatchObject({
      toets: 'nooit',
      inhoud: { namens: 'namens het college van burgemeester en wethouders van Heuvelstad, teammanager Wmo' },
    });
    expect(await statusVan(hs, melding)).toBe('afgerond');
    // R-031: de toewijzing en het bericht met de aanbieder, het product en de gemeentecode van Heuvelstad.
    const toewijzingen = await toewijzingenBij(hs, aanvraag);
    expect(toewijzingen).toMatchObject([{ aanbieder: 'aanbieder-heuvelstad', categorie: '02', code: 'HB01' }]);
    const uitgaand = await uitgaandBij(hs, toewijzingen[0]?.id ?? '');
    expect(uitgaand).toHaveLength(1);
    expect(uitgaand[0]?.inhoud).toContain('<Afzender>0363</Afzender>');
    expect(uitgaand[0]?.inhoud).toContain('<Ontvanger>00000002</Ontvanger>');
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
    expect(await hs.selectFrom('toets').select('aanvraag').where('aanvraag', '=', aanvraag).execute()).toEqual([]);
    // De weigering van Tara staat in Vlietdorp, niet in Heuvelstad.
    expect((await auditOp(hs, aanvraag)).map((a) => a.actor)).not.toContain(TARA.id);
    expect((await auditOp(vd, aanvraag)).map((a) => a.handeling)).toEqual(['vaststellen en bekendmaken geweigerd']);
  });

  it('per post: vaststellen, de taak, de brief, en pas met de verzenddag bekendgemaakt (GC-152, GC-199)', async () => {
    const { melding, aanvraag, persoon, bsn } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await vd
      .updateTable('persoon')
      .set({ voornamen: 'Sam', achternaam: 'van Voorbeeld' })
      .where('id', '=', persoon)
      .execute();
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });
    const opslag = new MeldingOpslag(databases);
    const audit = new Audittrail(databases);
    const taken = async (wie = FATIMA) =>
      (await new TakenBekijken(opslag, audit).voor(wie)).taken.filter((t) => t.melding === melding);
    const takenBijDeZaak = async () =>
      (await new MeldingInzien(opslag, audit, () => kalenderdatum('2027-02-16'), opslag).inzien(FATIMA, melding)).taken;
    expect(await taken()).toEqual([]);

    expect(await vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 })).toMatchObject({
      stand: 'vastgesteld, nog te versturen',
      bekendgemaaktOp: null,
    });
    expect(await statusVan(vd, melding)).toBe('in behandeling');
    expect(await berichtenBij(vd, melding)).toEqual([]);
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
    expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
    expect(await taken()).toMatchObject([{ soort: 'besluit versturen', sinds: BEKENDMAKEN }]);
    expect(await takenBijDeZaak()).toMatchObject([{ soort: 'besluit versturen', status: 'open', eigenaar: FATIMA.id }]);
    const tweede = await fout(vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }));
    expect(tweede).toMatchObject({ reden: 'al vastgesteld' });

    const brief = await perPost().openBrief(FATIMA, melding);
    expect(brief).toMatchObject({
      aan: 'Sam van Voorbeeld',
      dagtekening: '2027-02-15',
      motivering: CONCEPT.motivering,
    });
    expect(JSON.stringify(brief)).not.toContain(bsn);
    expect(await fout(perPost().openBrief(IRIS, melding))).toBeInstanceOf(MeldingNietGevonden);

    expect(await perPost().legVerzendingVast(FATIMA, melding, '2027-02-16')).toMatchObject({
      verzondenOp: '2027-02-16',
      bezwaarTot: '2027-03-30',
      binnenBeslistermijn: true,
    });
    expect(await statusVan(vd, melding)).toBe('afgerond');
    expect(await taken()).toEqual([]);
    expect(await takenBijDeZaak()).toEqual([]);
    expect(await berichtenBij(vd, melding)).toEqual([]);
    const [toewijzing] = await toewijzingenBij(vd, aanvraag);
    if (toewijzing === undefined) throw new Error('Geen toewijzing');
    expect(await uitgaandBij(vd, toewijzing.id)).toMatchObject([
      { aanleiding: 'bekendmaking', dagtekening: '2027-02-17' },
    ]);
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({
      stand: 'bekendgemaakt',
      kanaal: 'post',
      vastgesteld: { dagtekening: '2027-02-15', bekendgemaaktOp: '2027-02-16', bezwaarTot: '2027-03-30' },
    });
    expect((await auditOp(vd, aanvraag)).slice(-5).map((a) => a.handeling)).toEqual([
      'vaststellen',
      'vaststellen en bekendmaken geweigerd',
      'brief openen',
      'verzending vastleggen',
      'raadplegen',
    ]);
  });

  it('twee keer tegelijk de verzending vastleggen (ADR-0033): de tweede wacht, ziet de eerste en krijgt 409', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });
    await vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 });

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('beschikking_verzending')
          .values({ aanvraag, verzonden_op: '2027-02-16', actor: FATIMA.id, tijdstip: VERSTUREN })
          .execute();
      },
      () => perPost().legVerzendingVast(FATIMA, melding, '2027-02-17'),
    );

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
    expect((await auditOp(vd, aanvraag)).at(-1)?.handeling).toBe('verzending vastleggen geweigerd');
  });

  it('twee keer tegelijk vaststellen (ADR-0033): de tweede wacht, ziet de eerste en krijgt 409', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('beschikking')
          .values({
            aanvraag,
            volgnummer: 1,
            inhoud: JSON.stringify({ synthetisch: true }),
            sjabloonversie: '2026-12',
            toets: 'altijd',
            dagtekening: '2027-02-15',
            bekendgemaakt_op: BEKENDMAKEN,
            vastgesteld_door: TARA.id,
          })
          .execute();
      },
      () => vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }),
    );

    expect(f).toBeInstanceOf(StandVeranderd);
    expect(f).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(await berichtenBij(vd, melding)).toEqual([]);
    expect((await auditOp(vd, aanvraag)).at(-1)?.handeling).toBe('vaststellen en bekendmaken geweigerd');
  });

  it('de consulent slaat een nieuwe versie op terwijl de besluitvormer vaststelt: vaststellen wacht en wordt geweigerd', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, aanvraag, { versie: 1, verslagversie: 1 });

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
      () => vaststellen().stelVast(TARA, aanvraag, { versie: 1, verslagversie: 1 }),
    );

    expect(f).toBeInstanceOf(BeschikkingGeweigerd);
    expect(f).toMatchObject({ reden: 'niet aangeboden' });
    expect(await statusVan(vd, melding)).toBe('in behandeling');
  });
});

describe('een aanvraag intrekken (R-048)', () => {
  const intrekkingenBij = (aanvraag: string) =>
    vd
      .selectFrom('aanvraagintrekking')
      .select(['weg', 'actor', sql<string>`ingetrokken_op::text`.as('dag')])
      .where('aanvraag', '=', aanvraag)
      .execute();

  it('na een teruggestuurd concept: afgerond, een bericht, geen taak, geen besluit en niets naar de aanbieder (GC-203)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().stuurTerug(TARA, aanvraag, { ...V1, reden: 'Synthetische reden' });
    const taken = async () =>
      (await new TakenBekijken(new MeldingOpslag(databases), new Audittrail(databases)).voor(FATIMA)).taken.filter(
        (t) => t.melding === melding,
      );
    expect(await taken()).toMatchObject([{ soort: 'besluit teruggestuurd' }]);
    expect(await fout(intrekken().trekIn(IRIS, melding, INTREKKING))).toBeInstanceOf(MeldingNietGevonden);

    expect(await intrekken().trekIn(FATIMA, melding, INTREKKING)).toEqual({
      aanvraag,
      melding,
      ingetrokkenOp: '2027-02-12',
      weg: 'telefoon',
      kanaal: 'portaal',
    });

    expect(await intrekkingenBij(aanvraag)).toEqual([{ weg: 'telefoon', actor: FATIMA.id, dag: '2027-02-12' }]);
    expect(await statusVan(vd, melding)).toBe('afgerond');
    expect(await berichtenBij(vd, melding)).toMatchObject([
      { persoon, soort: 'aanvraag ingetrokken', bezwaar_tot: null, inhoud: { ingetrokkenOp: '2027-02-12' } },
    ]);
    expect(await taken()).toEqual([]);
    expect(await inDeLijst(TARA, aanvraag)).toBeUndefined();
    expect(await beschikkingenBij(vd, aanvraag)).toEqual([]);
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
    expect(await voorbereiden().inzien(FATIMA, melding)).toMatchObject({
      stand: 'ingetrokken',
      kanaal: 'portaal',
      intrekking: { ingetrokkenOp: '2027-02-12', weg: 'telefoon' },
    });
    expect(await fout(voorbereiden().opslaan(FATIMA, melding, CONCEPT, 1))).toMatchObject({ reden: 'ingetrokken' });
    expect((await auditOp(hs, melding)).map((a) => a.handeling)).toEqual(['aanvraag intrekken geweigerd']);
    expect((await auditOp(vd, aanvraag)).map((a) => a.handeling)).toContain('aanvraag intrekken');
  });

  it('zonder instemming met het portaal: geen bericht, wel een brief met de naam en zonder BSN', async () => {
    const { melding, persoon, bsn } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await vd
      .updateTable('persoon')
      .set({ voornamen: 'Sam', achternaam: 'van Voorbeeld' })
      .where('id', '=', persoon)
      .execute();

    expect(await intrekken().trekIn(FATIMA, melding, INTREKKING)).toMatchObject({ kanaal: 'post' });

    expect(await berichtenBij(vd, melding)).toEqual([]);
    const brief = await intrekken().openBrief(FATIMA, melding);
    expect(brief).toMatchObject({ aan: 'Sam van Voorbeeld', ingetrokkenOp: '2027-02-12' });
    expect(JSON.stringify(brief)).not.toContain(bsn);
  });

  it('terwijl de besluitvormer vaststelt: intrekken wacht, ziet het besluit en verandert niets', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await sql`insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening,
            vastgesteld_op, vastgesteld_door)
          values (${aanvraag}, 1, '{"synthetisch": true}', '1', 'altijd', 'post', '2027-02-15', ${BEKENDMAKEN}, ${TARA.id})`.execute(
          trx,
        );
      },
      () => intrekken().trekIn(FATIMA, melding, INTREKKING),
    );

    expect(f).toMatchObject({ reden: 'al vastgesteld' });
    expect(await intrekkingenBij(aanvraag)).toEqual([]);
    expect(await statusVan(vd, melding)).toBe('in behandeling');
  });

  it('terwijl de consulent intrekt: vaststellen wacht, ziet de intrekking en geeft geen besluit', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await vergrendel(trx, melding);
        await trx
          .insertInto('aanvraagintrekking')
          .values({ aanvraag, ingetrokken_op: '2027-02-12', weg: 'balie', actor: FATIMA.id, tijdstip: BEKENDMAKEN })
          .execute();
        await trx.updateTable('melding').set({ status: 'afgerond' }).where('id', '=', melding).execute();
      },
      () => vaststellen().stelVast(TARA, aanvraag, V1),
    );

    expect(f).toMatchObject({ reden: 'ingetrokken' });
    expect(await beschikkingenBij(vd, aanvraag)).toEqual([]);
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
  });

  it('twee keer tegelijk intrekken geeft één intrekking en één bericht', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, persoon);

    const uitkomsten = await Promise.all([1, 2].map(() => fout(intrekken().trekIn(FATIMA, melding, INTREKKING))));

    expect(uitkomsten.filter((u) => u === undefined)).toHaveLength(1);
    expect(uitkomsten.find((u) => u !== undefined)).toMatchObject({ reden: 'ingetrokken' });
    expect(await intrekkingenBij(aanvraag)).toHaveLength(1);
    expect(await berichtenBij(vd, melding)).toHaveLength(1);
  });
});

describe('opnieuw versturen (R-033)', () => {
  /** 2027-02-17 om 09:30 Nederlandse tijd (GC-168). */
  const OPNIEUW = '2027-02-17T08:30:00.000Z';
  const opnieuw = () =>
    new ToewijzingOpnieuwVersturen(
      new AanvraagOpslag(databases),
      () => OPNIEUW,
      randomUUID,
      brp,
      new IwmoBerichten(xsd),
    );

  /**
   * Een bekendgemaakte beschikking met een bericht dat de aanbieder afkeurde, en de open taak `retourbericht` die de
   * verzender daarbij maakt. De beheerrol zet de poging, het retourbericht en de taak neer, zoals de verzender dat doet.
   */
  async function afgekeurdBericht() {
    const zaak = await maakZaak(vd, FATIMA.id, 'begeleiding');
    await stemIn(vd, zaak.persoon);
    await voorbereiden().opslaan(FATIMA, zaak.melding, CONCEPT, null);
    await voorbereiden().aanbieden(FATIMA, zaak.melding, { versie: 1, verslagversie: 1 });
    await besluiten().keurGoed(TARA, zaak.aanvraag, { versie: 1, verslagversie: 1 });
    await vaststellen().stelVast(TARA, zaak.aanvraag, { versie: 1, verslagversie: 1 });
    const toewijzing = (await toewijzingenBij(vd, zaak.aanvraag))[0];
    if (toewijzing === undefined) throw new Error('Geen toewijzing na het bekendmaken');
    const eerste = (await uitgaandBij(vd, toewijzing.id))[0];
    if (eerste === undefined) throw new Error('Geen bericht na het bekendmaken');
    await vd
      .insertInto('verzendpoging')
      .values({ bericht: eerste.id, volgnummer: 1, tijdstip: '2027-02-15T10:01:00.000Z', uitkomst: 'aangenomen' })
      .execute();
    await vd
      .insertInto('retourbericht')
      .values({
        bericht: eerste.id,
        uitkomst: 'afgekeurd',
        retourcodes: ['0001'],
        identificatie_retour: `R${eerste.identificatie}`.slice(0, 12),
        dagtekening_retour: '2027-02-16',
        ontvangen_op: '2027-02-16T09:00:00.000Z',
      })
      .execute();
    const taak = (
      await vd
        .insertInto('taak')
        .values({ soort: 'retourbericht', melding: zaak.melding, uitgaand_bericht: eerste.id, aanleiding: 'afgekeurd' })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    return { ...zaak, toewijzing, eerste, taak };
  }

  it('AUD-044: een poging zonder uitkomst staat bij het bericht, ook als een latere poging het wel redde', async () => {
    const { melding, eerste } = await afgekeurdBericht();
    const bij = async () => (await voorbereiden().inzien(FATIMA, melding)) as object;
    expect(await bij()).toMatchObject({
      toewijzing: { berichten: [{ stand: 'afgekeurd', uitkomstOnbekendOp: null }] },
    });

    await vd
      .insertInto('verzendpoging')
      .values({ bericht: eerste.id, volgnummer: 2, tijdstip: '2027-02-15T10:02:00.000Z', uitkomst: 'onbekend' })
      .execute();

    expect(await bij()).toMatchObject({
      toewijzing: { berichten: [{ stand: 'afgekeurd', uitkomstOnbekendOp: '2027-02-15T10:02:00.000Z' }] },
    });
  });

  const afhandelingenVan = (taak: string) =>
    vd.selectFrom('taakafhandeling').select(['afgehandeld_door']).where('taak', '=', taak).execute();

  it('een nieuw bericht met een andere identificatie en hetzelfde toewijzingsnummer; de taak afgehandeld; één auditregel (GC-168)', async () => {
    const { melding, toewijzing, eerste, taak, bsn, persoon } = await afgekeurdBericht();
    expect(await statusVan(vd, melding)).toBe('afgerond');

    const antwoord = await opnieuw().verstuurOpnieuw(FATIMA, melding, taak);

    expect(antwoord).toEqual({ taak, status: 'afgehandeld', opnieuwVerstuurd: true });
    const berichten = (await uitgaandBij(vd, toewijzing.id)).sort(
      (a, b) => a.gemaakt_op.getTime() - b.gemaakt_op.getTime(),
    );
    expect(berichten.map((b) => b.aanleiding)).toEqual(['bekendmaking', 'opnieuw versturen']);
    const nieuw = berichten[1];
    // 1. Een andere identificatie; de echte XML (geldig tegen de XSD) noemt die en hetzelfde toewijzingsnummer.
    expect(nieuw?.identificatie).not.toBe(eerste.identificatie);
    expect(nieuw?.inhoud).toContain(`<iwmo:Identificatie>${nieuw?.identificatie}</iwmo:Identificatie>`);
    expect(nieuw?.inhoud).toContain(`<ToewijzingNummer>${toewijzing.toewijzingsnummer}</ToewijzingNummer>`);
    expect(nieuw?.inhoud).toContain(`<Bsn>${bsn}</Bsn>`);
    expect(new Date(nieuw?.gemaakt_op ?? 0).toISOString()).toBe(OPNIEUW);
    expect((await toewijzingenBij(vd, toewijzing.aanvraag)).map((t) => t.toewijzingsnummer)).toEqual([
      toewijzing.toewijzingsnummer,
    ]);
    // 2. De taak is afgehandeld.
    expect(await afhandelingenVan(taak)).toEqual([{ afgehandeld_door: FATIMA.id }]);
    // 3. Precies één regel erbij op de toewijzing, van Fatima.
    expect((await auditOp(vd, toewijzing.id)).filter((a) => a.handeling.startsWith('opnieuw versturen'))).toEqual([
      { actor: FATIMA.id, handeling: 'opnieuw versturen', objecttype: 'toewijzing', doel: 'besluit voorbereiden' },
    ]);
    // GC-170 (R-024, ADR-0036): de regels op de toewijzing en op het bericht zijn naar de cliënt te herleiden, met de
    // naam van de aanbieder. De verstrekking zelf schrijft de verzender; hier zet de beheerrol die auditregel neer.
    await vd
      .insertInto('audit')
      .values({
        gemeente: vlietdorp,
        actor: 'ketenverzender',
        actortype: 'systeem',
        handeling: 'verstrekken aan aanbieder',
        objecttype: 'uitgaand bericht',
        object_id: eerste.id,
        doel: 'levering door aanbieder',
      })
      .execute();
    const sporen = await new RaadplegingenOpslag(databases).binnen(vlietdorp, (o) => o.sporenVan(persoon));
    expect(
      sporen
        .filter((s) => s.objecttype === 'toewijzing' || s.objecttype === 'uitgaand bericht')
        .map((s) => [s.objecttype, s.handeling, s.actor, s.melding?.id, s.rolInZaak, s.aanbieder]),
    ).toEqual([
      ['toewijzing', 'toewijzen', 'ketenverzender', melding, 'cliënt', 'Aanbieder Vlietdorp (synthetisch)'],
      ['toewijzing', 'opnieuw versturen', FATIMA.id, melding, 'cliënt', 'Aanbieder Vlietdorp (synthetisch)'],
      [
        'uitgaand bericht',
        'verstrekken aan aanbieder',
        'ketenverzender',
        melding,
        'cliënt',
        'Aanbieder Vlietdorp (synthetisch)',
      ],
    ]);

    // Een tweede keer: de taak is al afgehandeld (409), geen derde bericht.
    const nogEens = await fout(opnieuw().verstuurOpnieuw(FATIMA, melding, taak));
    expect(nogEens).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect(nogEens).toMatchObject({ reden: 'taak al afgehandeld' });
    expect(await uitgaandBij(vd, toewijzing.id)).toHaveLength(2);
  });

  it('een andere consulent en een consulent van Heuvelstad: niet gevonden, met een auditregel in de eigen gemeente; niets geschreven', async () => {
    const { melding, toewijzing, taak } = await afgekeurdBericht();
    const daan = { id: id('C-16'), gemeente: vlietdorp, rollen: ['consulent'] };

    expect(await fout(opnieuw().verstuurOpnieuw(daan, melding, taak))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(opnieuw().verstuurOpnieuw(IRIS, melding, taak))).toBeInstanceOf(MeldingNietGevonden);

    expect(await uitgaandBij(vd, toewijzing.id)).toHaveLength(1);
    expect(await afhandelingenVan(taak)).toEqual([]);
    expect((await auditOp(vd, melding)).filter((a) => a.handeling === 'opnieuw versturen geweigerd')).toEqual([
      { actor: daan.id, handeling: 'opnieuw versturen geweigerd', objecttype: 'melding', doel: 'besluit voorbereiden' },
    ]);
    expect((await auditOp(hs, melding)).map((a) => [a.actor, a.handeling])).toEqual([
      [IRIS.id, 'opnieuw versturen geweigerd'],
    ]);
  });

  it('afhandelen zonder opnieuw te versturen: de reden staat bij de afhandeling, geen nieuw bericht, één auditregel op de taak', async () => {
    const { melding, toewijzing, taak } = await afgekeurdBericht();

    // Zonder reden: geweigerd, de taak blijft open.
    expect(await fout(opnieuw().handelAfZonderVersturen(FATIMA, melding, taak, { reden: '  ' }))).toMatchObject({
      reden: 'reden ontbreekt',
    });
    expect(await afhandelingenVan(taak)).toEqual([]);

    const antwoord = await opnieuw().handelAfZonderVersturen(FATIMA, melding, taak, {
      reden: ' Synthetische reden: de zorg is anders geregeld. ',
    });

    expect(antwoord).toEqual({ taak, status: 'afgehandeld', opnieuwVerstuurd: false });
    expect(
      await vd.selectFrom('taakafhandeling').select(['afgehandeld_door', 'reden']).where('taak', '=', taak).execute(),
    ).toEqual([{ afgehandeld_door: FATIMA.id, reden: 'Synthetische reden: de zorg is anders geregeld.' }]);
    expect(await uitgaandBij(vd, toewijzing.id)).toHaveLength(1);
    expect(await auditOp(vd, taak)).toEqual([
      { actor: FATIMA.id, handeling: 'taak afhandelen geweigerd', objecttype: 'taak', doel: 'besluit voorbereiden' },
      { actor: FATIMA.id, handeling: 'taak afhandelen', objecttype: 'taak', doel: 'besluit voorbereiden' },
    ]);

    // Daarna kan opnieuw versturen niet meer: de taak is afgehandeld (409).
    expect(await fout(opnieuw().verstuurOpnieuw(FATIMA, melding, taak))).toMatchObject({
      reden: 'taak al afgehandeld',
    });
    expect(await uitgaandBij(vd, toewijzing.id)).toHaveLength(1);
  });

  it('twee keer tegelijk (ADR-0033): de tweede wacht, ziet de eerste en krijgt 409 met een auditregel; één nieuw bericht (GC-169)', async () => {
    const { melding, toewijzing, eerste, taak } = await afgekeurdBericht();

    const f = await terwijlDeEersteVasthoudt(
      async (trx) => {
        // De eerste: de lock, het nieuwe bericht en de afhandeling van de taak, nog niet gecommit.
        await vergrendel(trx, melding);
        await trx
          .insertInto('uitgaand_bericht')
          .values({
            toewijzing: toewijzing.id,
            soort: 'WMO301',
            identificatie: `T${run}`,
            dagtekening: '2027-02-17',
            aanleiding: 'opnieuw versturen',
            inhoud: eerste.inhoud,
            gemaakt_op: OPNIEUW,
          })
          .execute();
        await trx
          .insertInto('taakafhandeling')
          .values({ taak, afgehandeld_door: FATIMA.id, tijdstip: OPNIEUW })
          .execute();
      },
      () => opnieuw().verstuurOpnieuw(FATIMA, melding, taak),
    );

    expect(f).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect(f).toMatchObject({ reden: 'taak al afgehandeld' });
    // 1. Precies één nieuw bericht; 3. nog steeds één toewijzingsnummer.
    expect(await uitgaandBij(vd, toewijzing.id)).toHaveLength(2);
    expect(await toewijzingenBij(vd, toewijzing.aanvraag)).toHaveLength(1);
    // 2. De auditregel van de weigering.
    expect((await auditOp(vd, toewijzing.id)).at(-1)).toEqual({
      actor: FATIMA.id,
      handeling: 'opnieuw versturen geweigerd',
      objecttype: 'toewijzing',
      doel: 'besluit voorbereiden',
    });
  });
});

describe('een aanvraag afwijzen (R-088, R-089; ADR-0055)', () => {
  const AFWIJZING = {
    uitkomst: 'afwijzing',
    motivering: 'Synthetische motivering van de afwijzing.',
    afwijzing: {
      gronden: ['eigen mogelijkheden', 'werkt niet mee'],
      gevraagd: 'Een synthetisch onderzoek.',
      gevraagdOp: ['2027-02-08', '2027-02-09'],
      steuntOpAfwijkendeGegevens: true,
    },
  };
  const VRAAG = { afwijking: 'Synthetische afwijking.', uiterlijk: '2027-02-12' };
  const reactieEnUitstel = (nu = NU) => new ReactieEnUitstel(new AanvraagOpslag(databases), () => nu, randomUUID);

  it('van het concept via de vraag en de reactie tot het bericht, zonder BSN en zonder toewijzing (GC-305, GC-308)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden', false);
    await stemIn(vd, persoon);
    const opgeslagen = await voorbereiden().opslaan(FATIMA, melding, AFWIJZING, null);
    expect(opgeslagen).toMatchObject({
      concept: { uitkomst: 'afwijzing', afwijzing: AFWIJZING.afwijzing },
      eerstReageren: 'reactie nog niet gevraagd',
    });
    await reactieEnUitstel().vraagReactie(FATIMA, melding, VRAAG);
    expect(await fout(voorbereiden().aanbieden(FATIMA, melding, V1))).toMatchObject({ reden: 'reactie afwachten' });
    await reactieEnUitstel('2027-02-10T09:00:00.000Z').legReactieVast(FATIMA, melding, {
      vraag: 1,
      dag: '2027-02-10',
      weg: 'balie',
      inhoud: 'Synthetische reactie.',
    });
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    expect(await inDeLijst(TARA, aanvraag)).toMatchObject({ stand: 'wacht op toets' });

    // Een andere aanbieder raakt een afwijzing niet.
    const product = await wmoproduct(vd, 'hulp-bij-het-huishouden');
    try {
      await product.wijzig({ code: 'PROEF' });
      expect((await inDeLijst(TARA, aanvraag))?.stand).toBe('wacht op toets');
      await besluiten().keurGoed(TARA, aanvraag, V1);
      await vaststellen().stelVast(TARA, aanvraag, V1);
    } finally {
      await product.wijzig();
    }

    const rij = await vd
      .selectFrom('beschikking')
      .select(['uitkomst', 'inhoud'])
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(rij).toMatchObject({ uitkomst: 'afwijzing', inhoud: { uitkomst: 'afwijzing' } });
    expect((await berichtenBij(vd, melding)).map((b) => b.soort).sort()).toEqual(['beschikking', 'reactie gevraagd']);
    expect(await statusVan(vd, melding)).toBe('afgerond');
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
  });

  it('per post: vaststellen, de brief en de verzending; ook dan geen toewijzing (GC-306)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding', false);
    const afwijzing = { ...AFWIJZING.afwijzing, steuntOpAfwijkendeGegevens: false };
    await voorbereiden().opslaan(FATIMA, melding, { ...AFWIJZING, afwijzing }, null);
    await voorbereiden().aanbieden(FATIMA, melding, V1);
    await besluiten().keurGoed(TARA, aanvraag, V1);
    await vaststellen().stelVast(TARA, aanvraag, V1);
    expect(await perPost().openBrief(FATIMA, melding)).toMatchObject({ gevraagd: 'Een synthetisch onderzoek.' });
    await perPost().legVerzendingVast(FATIMA, melding, '2027-02-17');
    expect(await statusVan(vd, melding)).toBe('afgerond');
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);
  });

  it('uitstel telt in de zaak, de lijst Besluiten en beide werklijsten (GC-309)', async () => {
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const uitstel = { ingestemdOp: '2027-02-09', weg: 'brief', eersteDag: '2027-02-10', laatsteDag: '2027-02-16' };
    expect(await reactieEnUitstel().legUitstelVast(FATIMA, melding, uitstel)).toMatchObject({
      uitersteDatum: '2027-03-01',
    });
    await voorbereiden().opslaan(FATIMA, melding, CONCEPT, null);
    expect(await voorbereiden().aanbieden(FATIMA, melding, V1)).toMatchObject({
      uitstel: [uitstel],
      aanvraag: { beslistermijn: { einddatum: '2027-03-01' } },
    });
    expect((await inDeLijst(TARA, aanvraag))?.uitersteDatum).toBe('2027-03-01');
    const opslag = new MeldingOpslag(databases);
    for (const lijst of [
      await opslag.toegewezenAan(vlietdorp, FATIMA.id),
      await opslag.bijTeams(vlietdorp, ['standaard']),
    ]) {
      const zaak = lijst.find((m) => m.id === melding);
      if (zaak === undefined) throw new Error('De melding staat niet in de lijst');
      expect(regelVoor(zaak, kalenderdatum('2027-02-10'), []).einddatum).toBe('2027-03-01');
      expect(regelVoor(zaak, kalenderdatum('2027-02-08'), []).einddatum).toBe('2027-02-22');
    }
  });

  it('een andere gemeente ziet de zaak niet: niet gevonden, met een auditregel in de eigen gemeente', async () => {
    const { melding } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    expect(await fout(reactieEnUitstel().vraagReactie(IRIS, melding, VRAAG))).toBeInstanceOf(MeldingNietGevonden);
    expect(await auditOp(vd, melding)).toEqual([]);
    expect((await auditOp(hs, melding)).map((a) => a.handeling)).toEqual(['reactie vragen geweigerd']);
  });
});

describe('om aanvulling vragen, en niet behandelen (R-090; ADR-0055)', () => {
  const OFFERTE = 'Synthetische offerte';
  const NIET_BEHANDELEN = { uitkomst: 'niet behandelen', motivering: 'Synthetische motivering.' };
  // Het verzoek krijgt de dag van vandaag in de test; de klok loopt per handeling op.
  const op = (dag: string) => `${dag}T09:00:00.000Z`;
  const opslag = () => new AanvraagOpslag(databases);
  const aanvullen = (dag: string) => new AanvraagAanvullen(opslag(), () => op(dag), randomUUID);
  const voorbereidenOp = (dag: string) =>
    new BeschikkingVoorbereiden(
      opslag(),
      () => op(dag),
      new ToewijzingBijBekendmaken(randomUUID, brp, new IwmoBerichten(xsd)),
    );
  const besluitenOp = (dag: string) => new Besluiten(opslag(), () => op(dag));
  const vaststellenOp = (dag: string) =>
    new BeschikkingVaststellen(opslag(), () => op(dag), randomUUID, 'proefversie', brp, new IwmoBerichten(xsd));
  const vraag = (melding: string, stukken = [OFFERTE]) =>
    aanvullen('2027-02-10').vraag(FATIMA, melding, { stukken, uiterlijk: '2027-02-24' });

  it('van de vraag tot het besluit, met de termijn in de lijsten (GC-316)', async () => {
    const { melding, aanvraag, persoon } = await maakZaak(vd, FATIMA.id, 'hulp-bij-het-huishouden', false);
    await stemIn(vd, persoon);
    expect(await vraag(melding, [OFFERTE, 'Synthetische foto'])).toMatchObject({ kanaal: 'portaal' });
    expect(await fout(vraag(melding))).toMatchObject({ reden: 'aanvulling al gevraagd' });
    await aanvullen('2027-02-19').legStukVast(FATIMA, melding, { stuk: 2, dag: '2027-02-18', weg: 'e-mail' });

    const meldingen = new MeldingOpslag(databases);
    const inDeLijsten = async () => {
      const eigen = (await meldingen.toegewezenAan(vlietdorp, FATIMA.id)).find((m) => m.id === melding);
      const team = (await meldingen.bijTeams(vlietdorp, ['standaard'])).find((m) => m.id === melding);
      if (eigen === undefined || team === undefined) throw new Error('De melding staat niet in beide lijsten');
      expect(team.aanvulling).toEqual(eigen.aanvulling);
      return eigen;
    };
    const zaak = await inDeLijsten();
    expect(regelVoor(zaak, kalenderdatum('2027-02-20'), [])).toMatchObject({
      einddatum: null,
      termijnstatus: 'staat stil',
    });
    expect(wachtOpBij(zaak, kalenderdatum('2027-02-20'))).toBe('inwoner');
    expect(regelVoor(zaak, kalenderdatum('2027-02-25'), []).einddatum).toBe('2027-03-08');

    await voorbereidenOp('2027-02-25').opslaan(FATIMA, melding, NIET_BEHANDELEN, null);
    expect(await voorbereidenOp('2027-02-25').aanbieden(FATIMA, melding, V1)).toMatchObject({
      stand: 'wacht op toets',
      aanvulling: {
        stand: 'termijn verstreken',
        nietBehandelenTotEnMet: '2027-03-24',
        stukken: [
          { stuk: 1, omschrijving: OFFERTE, ontvangenOp: null, weg: null },
          { stuk: 2, omschrijving: 'Synthetische foto', ontvangenOp: '2027-02-18', weg: 'e-mail' },
        ],
      },
    });
    const { besluiten: lijst } = await besluitenOp('2027-02-25').lijst(TARA);
    expect(lijst.find((b) => b.aanvraag === aanvraag)?.uitersteDatum).toBe('2027-03-08');
    await besluitenOp('2027-02-26').keurGoed(TARA, aanvraag, V1);
    await vaststellenOp('2027-02-26').stelVast(TARA, aanvraag, V1);

    const rij = await vd
      .selectFrom('beschikking')
      .select(['uitkomst', 'inhoud'])
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(rij).toMatchObject({
      uitkomst: 'niet behandelen',
      inhoud: { uitkomst: 'niet behandelen', ontbreekt: [OFFERTE], gevraagdOp: '2027-02-10' },
    });
    expect((await berichtenBij(vd, melding)).map((b) => b.soort).sort()).toEqual([
      'aanvulling gevraagd',
      'beschikking',
    ]);
    expect(await statusVan(vd, melding)).toBe('afgerond');
    expect(await toewijzingenBij(vd, aanvraag)).toEqual([]);

    // R-086 van wmo-melding: het wachten telt bij de inwoner, van de vraag tot de laatste dag.
    const { besluiten: klaar } = await leesAfgerondeZaken(vd, ['standaard'], kalenderdatum('2027-02-26'));
    expect(klaar.map((k) => k.stukken)).toContainEqual({ gevraagdOp: '2027-02-10', einde: '2027-02-24' });
  });

  it('een stuk dat na het aanbieden binnenkomt, en vier weken die voorbijgaan: het besluit ligt weer bij de consulent', async () => {
    const taken = async (van: string) =>
      (await new TakenBekijken(new MeldingOpslag(databases), new Audittrail(databases)).voor(FATIMA)).taken
        .filter((t) => t.melding === van)
        .map((t) => t.soort);
    const { melding, aanvraag } = await maakZaak(vd, FATIMA.id, 'begeleiding', false);
    await vraag(melding);
    await voorbereidenOp('2027-02-25').opslaan(FATIMA, melding, NIET_BEHANDELEN, null);
    await voorbereidenOp('2027-02-25').aanbieden(FATIMA, melding, V1);
    expect(await taken(melding)).toEqual([]);
    await aanvullen('2027-02-26').legStukVast(FATIMA, melding, { stuk: 1, dag: '2027-02-26', weg: 'balie' });
    expect(await fout(besluitenOp('2027-02-26').keurGoed(TARA, aanvraag, V1))).toMatchObject({
      reden: 'niet behandelen kan niet meer',
    });
    expect(await taken(melding)).toEqual(['besluit opnieuw aanbieden']);

    // De lijst met taken rekent met de dag van vandaag: daarom een vraag die al lang geleden afliep.
    const oud = await maakZaak(vd, FATIMA.id, 'begeleiding', false);
    await vd
      .insertInto('aanvulverzoek')
      .values({
        aanvraag: oud.aanvraag,
        stukken: [OFFERTE],
        gevraagd_op: '2026-11-02',
        uiterlijk: '2026-11-09',
        kanaal: 'post',
        actor: FATIMA.id,
        tijdstip: op('2026-11-02'),
      })
      .execute();
    await voorbereidenOp('2026-12-07').opslaan(FATIMA, oud.melding, NIET_BEHANDELEN, null);
    await voorbereidenOp('2026-12-07').aanbieden(FATIMA, oud.melding, V1);
    expect(await taken(oud.melding)).toEqual(['besluit opnieuw aanbieden']);
  });

  it('een andere gemeente ziet de zaak niet: niet gevonden, met een auditregel in de eigen gemeente', async () => {
    const { melding } = await maakZaak(vd, FATIMA.id, 'begeleiding');
    const poging = aanvullen('2027-02-10').vraag(IRIS, melding, { stukken: [OFFERTE], uiterlijk: '2027-02-24' });
    expect(await fout(poging)).toBeInstanceOf(MeldingNietGevonden);
    expect(await auditOp(vd, melding)).toEqual([]);
    expect((await auditOp(hs, melding)).map((a) => a.handeling)).toEqual(['aanvulling vragen geweigerd']);
  });
});
