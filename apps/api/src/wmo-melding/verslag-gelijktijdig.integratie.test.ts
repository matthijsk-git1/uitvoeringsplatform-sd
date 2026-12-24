import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { VerslagOpslag } from './adapters/database/verslag-opslag.js';
import { AlAfgehandeld, CorrectieNietOvernemen, CorrectieVerwerken } from './application/correctie-afhandelen.js';
import { ConceptVeranderd } from './application/concept-veranderd.js';
import { MeldingNietGevonden } from './application/melding-inzien.js';
import type { Medewerker } from './application/poorten.js';
import { ConceptBijwerken } from './application/verslag-opstellen.js';
import { AlVerstrekt, VerslagVerstrekken } from './application/verslag-verstrekken.js';
import type { Verslagtransacties } from './application/verslagopslag.js';

// ADR-0033 tegen een echte postgres: twee transacties botsen echt, zonder pg_sleep. Transactie A doet haar
// werk en blijft open. Dan start B. De test wacht tot `pg_blocking_pids` laat zien dat B op A wacht (of tot
// B al klaar is: dat is de fout die de lock moet voorkomen). Dan commit A en toetst de test B en de audit.
// De use cases draaien met de echte adapter als app-rol; de opzet doet de beheerrol. Geen Keycloak nodig.
// Elke test maakt een eigen melding met een eigen cliënt zonder BSN; de consulent-ID's zijn uniek per run
// (LES-0011). Alle gegevens synthetisch.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const run = randomUUID().slice(0, 8);
const consulent = (naam: string): Medewerker => ({
  id: `C-VS5-${naam}-${run}`,
  gemeente: vlietdorp,
  rollen: ['consulent'],
});
const C1 = consulent('een');
const C2 = consulent('twee');
const NU = '2026-11-13T10:00:00.000Z';

let databases: GemeenteDatabases;
let db: Kysely<Schema>;
let opslag: VerslagOpslag;

beforeAll(() => {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  databases = new GemeenteDatabases(configuratie);
  opslag = new VerslagOpslag(databases);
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
});

afterAll(async () => {
  await databases?.onModuleDestroy();
  await db?.destroy();
});

const onderwerpen = (a: string) =>
  ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    herkomst: 'gesprek',
  }));

/** Een eigen melding, toegewezen aan C1, met een cliënt zonder BSN die instemt met het portaal. */
async function nieuweMelding(): Promise<string> {
  const melding = `M-VS5-${randomUUID()}`;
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
      meldingsdatum: '2026-11-02',
      toegewezen_aan: C1.id,
      status: 'in behandeling',
      team: 'standaard',
    })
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

const bijwerken = (transacties: Verslagtransacties = opslag) =>
  new ConceptBijwerken(
    transacties,
    () => NU,
    () => `V-VS5-${randomUUID()}`,
  );
// Elk concept in deze tests is opgeslagen op NU, dus de consulent zag `bijgewerkt` NU (besluit B5, #257).
const verstrekken = (transacties: Verslagtransacties = opslag) => new VerslagVerstrekken(transacties, () => NU);
const verwerken = (transacties: Verslagtransacties = opslag) => new CorrectieVerwerken(transacties, () => NU);
const nietOvernemen = (transacties: Verslagtransacties = opslag) => new CorrectieNietOvernemen(transacties, () => NU);

/** Een verstrekt verslag (versie 1) met open correctieverzoeken en hun taken. */
async function verstrektMetVerzoeken(
  melding: string,
  aantal: number,
): Promise<{ verslag: string; verzoeken: string[] }> {
  await bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch: woont alleen.'), null);
  const { verslag } = await verstrekken().verstrekken(C1, melding, NU);
  const persoon = (
    await db.selectFrom('betrokkenheid').select('persoon').where('melding', '=', melding).executeTakeFirstOrThrow()
  ).persoon;
  const verzoeken: string[] = [];
  for (let i = 0; i < aantal; i++) {
    const id = `CV-VS5-${randomUUID()}`;
    await db
      .insertInto('correctieverzoek')
      .values({ id, verslag, versie: 1, persoon, tekst: `Synthetisch: correctie ${i}`, ingediend_op: NU })
      .execute();
    await db.insertInto('taak').values({ soort: 'correctieverzoek', melding, correctieverzoek: id }).execute();
    verzoeken.push(id);
  }
  return { verslag, verzoeken };
}

/**
 * Transacties die na het werk open blijven tot `ga()`: zo houdt A haar lock en haar schrijfwerk vast.
 * `gedaan` komt vrij als het werk klaar is (of faalt).
 */
function metPoort() {
  let gedaan = (): void => undefined;
  let ga = (): void => undefined;
  const isGedaan = new Promise<void>((los) => {
    gedaan = los;
  });
  const poort = new Promise<void>((los) => {
    ga = los;
  });
  const transacties: Verslagtransacties = {
    binnen: (gemeente, werk) =>
      opslag.binnen(gemeente, async (o) => {
        try {
          return await werk(o);
        } finally {
          gedaan();
          await poort;
        }
      }),
  };
  return { transacties, isGedaan, ga };
}

/** Het ene proces dat open in een transactie staat: A. */
async function openTransactie(): Promise<number> {
  const rijen = (
    await sql<{ pid: number }>`
      select pid from pg_stat_activity
      where datname = current_database() and state = 'idle in transaction' and pid <> pg_backend_pid()`.execute(db)
  ).rows;
  expect(rijen).toHaveLength(1);
  return rijen[0]?.pid ?? 0;
}

/**
 * Wacht tot B op A wacht volgens `pg_blocking_pids`, of tot B al klaar is. Geen vaste slaap: de test
 * kijkt steeds opnieuw, tot hoogstens tien seconden.
 */
async function wachtOpB(a: number, b: Promise<unknown>): Promise<'wacht op A' | 'klaar zonder te wachten'> {
  let klaar = false;
  b.then(
    () => (klaar = true),
    () => (klaar = true),
  );
  for (let poging = 0; poging < 500; poging++) {
    if (klaar) return 'klaar zonder te wachten';
    const wachtend = await sql<{ aantal: number }>`
      select count(*)::int as aantal from pg_stat_activity where ${a}::int = any(pg_blocking_pids(pid))`.execute(db);
    if ((wachtend.rows[0]?.aantal ?? 0) > 0) return 'wacht op A';
    await new Promise((los) => setTimeout(los, 20));
  }
  throw new Error('B wacht niet op A en is ook niet klaar');
}

/** Wat B deed: gelukt, of de naam van de fout; bij een databasefout met de SQLSTATE, zoals `error 23505`. */
const uitkomstVan = (b: Promise<unknown>) =>
  b.then(
    () => 'gelukt',
    (fout: unknown) => {
      if (!(fout instanceof Error)) return 'onbekend';
      return 'code' in fout && typeof fout.code === 'string' ? `${fout.name} ${fout.code}` : fout.name;
    },
  );

/**
 * Start B terwijl A open staat, wacht tot B op A wacht (of al klaar is) en laat A dan committen. A gaat
 * altijd door, ook als de test faalt, zodat er geen transactie open blijft.
 */
async function laatBotsen(ga: () => void, start: () => Promise<unknown>) {
  try {
    const a = await openTransactie();
    const uitkomst = uitkomstVan(start());
    return { stand: await wachtOpB(a, uitkomst), uitkomst };
  } finally {
    ga();
  }
}

/** De auditregels van deze consulent op de melding en het verslag. */
async function auditVan(medewerker: Medewerker, ...objecten: string[]) {
  return db
    .selectFrom('audit')
    .select(['handeling', 'objecttype'])
    .where('actor', '=', medewerker.id)
    .where('object_id', 'in', objecten)
    .orderBy('id')
    .execute();
}

const versiesVan = async (verslag: string) =>
  (
    await db.selectFrom('verslagversie').select('versie').where('verslag', '=', verslag).orderBy('versie').execute()
  ).map((r) => r.versie);

describe('gelijktijdig op één melding tegen postgres (ADR-0033)', () => {
  it('AUD-021: twee eerste schrijvers, ook bij exact hetzelfde tijdstip', async () => {
    const melding = await nieuweMelding();
    const a = metPoort();
    const eerste = bijwerken(a.transacties).bijwerken(C1, melding, onderwerpen('Synthetisch A'), null);
    await a.isGedaan;
    const { stand, uitkomst } = await laatBotsen(a.ga, () =>
      bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch B'), null),
    );
    expect(stand).toBe('wacht op A');
    const { verslag } = await eerste;
    expect(await uitkomst).toBe(new ConceptVeranderd().name);
    if (!verslag) throw new Error('Geen verslag');
    expect((await auditVan(C1, melding, verslag)).slice(-1)).toEqual([
      { handeling: 'verslag bijwerken geweigerd', objecttype: 'melding' },
    ]);
    const tweede = await bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch C'), 1);
    expect(tweede.conceptversie).toBe(2);
    await expect(bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch D'), 1)).rejects.toBeInstanceOf(
      ConceptVeranderd,
    );
  });

  it('twee keer verstrekken: B wacht op A en krijgt daarna 409 met één auditregel', async () => {
    const melding = await nieuweMelding();
    await bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch: woont alleen.'), null);

    const a = metPoort();
    const eerste = verstrekken(a.transacties).verstrekken(C1, melding, NU);
    await a.isGedaan;
    const { stand, uitkomst: b } = await laatBotsen(a.ga, () => verstrekken().verstrekken(C1, melding, NU));
    expect(stand).toBe('wacht op A');
    const { verslag } = await eerste;

    expect(await b).toBe(new AlVerstrekt().name);
    expect(await versiesVan(verslag)).toEqual([1]);
    const erna = (await auditVan(C1, melding, verslag)).slice(-2);
    expect(erna).toEqual([
      { handeling: 'verstrekken', objecttype: 'verslag' },
      { handeling: 'verstrekken geweigerd', objecttype: 'verslag' },
    ]);
  });

  it('hetzelfde correctieverzoek twee keer verwerken: één versie 2, B 409 met een auditregel', async () => {
    const melding = await nieuweMelding();
    const { verslag, verzoeken } = await verstrektMetVerzoeken(melding, 1);
    const verzoek = verzoeken[0] ?? '';

    const a = metPoort();
    const eerste = verwerken(a.transacties).verwerken(
      C1,
      melding,
      verzoek,
      onderwerpen('Synthetisch: woont samen.'),
      NU,
    );
    await a.isGedaan;
    const { stand, uitkomst: b } = await laatBotsen(a.ga, () =>
      verwerken().verwerken(C1, melding, verzoek, onderwerpen('Synthetisch: woont samen.'), NU),
    );
    expect(stand).toBe('wacht op A');
    await eerste;

    expect(await b).toBe(new AlAfgehandeld().name);
    expect(await versiesVan(verslag)).toEqual([1, 2]);
    const afhandelingen = await db
      .selectFrom('correctieafhandeling')
      .select('uitkomst')
      .where('correctieverzoek', '=', verzoek)
      .execute();
    expect(afhandelingen).toEqual([{ uitkomst: 'verwerkt' }]);
    expect((await auditVan(C1, verslag)).slice(-2)).toEqual([
      { handeling: 'corrigeren', objecttype: 'verslag' },
      { handeling: 'corrigeren geweigerd', objecttype: 'verslag' },
    ]);
  });

  it('verwerken en niet overnemen tegelijk: één afhandeling, B 409 met een auditregel', async () => {
    const melding = await nieuweMelding();
    const { verslag, verzoeken } = await verstrektMetVerzoeken(melding, 1);
    const verzoek = verzoeken[0] ?? '';

    const a = metPoort();
    const eerste = verwerken(a.transacties).verwerken(
      C1,
      melding,
      verzoek,
      onderwerpen('Synthetisch: woont samen.'),
      NU,
    );
    await a.isGedaan;
    const { stand, uitkomst: b } = await laatBotsen(a.ga, () =>
      nietOvernemen().nietOvernemen(C1, melding, verzoek, { uitleg: 'Synthetisch: klopt al.' }),
    );
    expect(stand).toBe('wacht op A');
    await eerste;

    expect(await b).toBe(new AlAfgehandeld().name);
    const afhandelingen = await db
      .selectFrom('correctieafhandeling')
      .select('uitkomst')
      .where('correctieverzoek', '=', verzoek)
      .execute();
    expect(afhandelingen).toEqual([{ uitkomst: 'verwerkt' }]);
    expect((await auditVan(C1, verzoek)).slice(-1)).toEqual([
      { handeling: 'correctie afhandelen geweigerd', objecttype: 'correctieverzoek' },
    ]);
    expect((await auditVan(C1, verslag)).slice(-1)).toEqual([{ handeling: 'corrigeren', objecttype: 'verslag' }]);
  });

  it('twee verschillende correctieverzoeken: B zag het concept van voor A, dus 409; daarna versie 3', async () => {
    const melding = await nieuweMelding();
    const { verslag, verzoeken } = await verstrektMetVerzoeken(melding, 2);
    // A schrijft het concept op een later tijdstip dan B zag (besluit B5, #257; dreigingsmodel verslag T3).
    const LATER = '2026-11-13T10:05:00.000Z';

    const a = metPoort();
    const eerste = new CorrectieVerwerken(a.transacties, () => LATER).verwerken(
      C1,
      melding,
      verzoeken[0] ?? '',
      onderwerpen('Synthetisch: woont samen.'),
      NU,
    );
    await a.isGedaan;
    const { stand, uitkomst: b } = await laatBotsen(a.ga, () =>
      verwerken().verwerken(C1, melding, verzoeken[1] ?? '', onderwerpen('Synthetisch: woont met een kat.'), NU),
    );
    expect(stand).toBe('wacht op A');

    expect((await eerste).versie).toBe(2);
    expect(await b).toBe(new ConceptVeranderd().name);
    expect(await versiesVan(verslag)).toEqual([1, 2]);
    expect((await auditVan(C1, verslag)).slice(-2)).toEqual([
      { handeling: 'corrigeren', objecttype: 'verslag' },
      { handeling: 'corrigeren geweigerd', objecttype: 'verslag' },
    ]);

    // Met het concept zoals het nu is, wordt het tweede verzoek versie 3.
    const derde = await verwerken().verwerken(
      C1,
      melding,
      verzoeken[1] ?? '',
      onderwerpen('Synthetisch: woont met een kat.'),
      LATER,
    );
    expect(derde.versie).toBe(3);
    expect(await versiesVan(verslag)).toEqual([1, 2, 3]);
  });

  describe('T5: herverdelen terwijl de vorige consulent schrijft', () => {
    /** A: de beheerrol doet de update van herverdelen (naar C2) en houdt de transactie open. */
    async function herverdeelOpen(melding: string) {
      let gedaan = (): void => undefined;
      let ga = (): void => undefined;
      const isGedaan = new Promise<void>((los) => {
        gedaan = los;
      });
      const poort = new Promise<void>((los) => {
        ga = los;
      });
      const klaar = db.transaction().execute(async (trx) => {
        await trx.updateTable('melding').set({ toegewezen_aan: C2.id }).where('id', '=', melding).execute();
        gedaan();
        await poort;
      });
      await isGedaan;
      return { ga, klaar };
    }

    it('het concept bijwerken: B wacht, krijgt daarna 404 met een auditregel; het concept blijft', async () => {
      const melding = await nieuweMelding();
      const { verslag } = await bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch: oud.'), null);
      if (verslag === null) throw new Error('geen verslag');

      const a = await herverdeelOpen(melding);
      const { stand, uitkomst: b } = await laatBotsen(a.ga, () =>
        bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch: nieuw.'), null),
      );
      expect(stand).toBe('wacht op A');
      await a.klaar;

      expect(await b).toBe(new MeldingNietGevonden().name);
      const a1 = await db
        .selectFrom('conceptonderwerp')
        .select('inhoud')
        .where('verslag', '=', verslag)
        .where('letter', '=', 'a')
        .executeTakeFirstOrThrow();
      expect(a1.inhoud).toBe('Synthetisch: oud.');
      expect((await auditVan(C1, melding, verslag)).slice(-1)).toEqual([
        { handeling: 'verslag bijwerken geweigerd', objecttype: 'melding' },
      ]);
    });

    it('verstrekken: B wacht, krijgt daarna 404 met een auditregel; er is geen versie', async () => {
      const melding = await nieuweMelding();
      const { verslag } = await bijwerken().bijwerken(C1, melding, onderwerpen('Synthetisch: oud.'), null);
      if (verslag === null) throw new Error('geen verslag');

      const a = await herverdeelOpen(melding);
      const { stand, uitkomst: b } = await laatBotsen(a.ga, () => verstrekken().verstrekken(C1, melding, NU));
      expect(stand).toBe('wacht op A');
      await a.klaar;

      expect(await b).toBe(new MeldingNietGevonden().name);
      expect(await versiesVan(verslag)).toEqual([]);
      expect((await auditVan(C1, melding, verslag)).slice(-1)).toEqual([
        { handeling: 'verstrekken geweigerd', objecttype: 'melding' },
      ]);
    });
  });
});
