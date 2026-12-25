import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { GesimuleerdeBrp } from '../personen/adapters/gesimuleerde-brp.js';
import { type Bsn, parseBsn } from '../personen/domain/koppelen.js';
import { KEES_GEGEVENS, willekeurigTestnummer } from '../testhulp/bsn.testhulp.js';
import { STANDAARDTEAM } from '../database/migraties/0004-team.js';
import { BerichtOpslag } from './adapters/database/bericht-opslag.js';
import { PortaalOpslag } from './adapters/database/portaal-opslag.js';
import { ZaakOpslag } from './adapters/database/zaak-opslag.js';
import { Berichten } from './application/berichten.js';
import { ContactmomentRegistreren, ContactmomentVastleggen } from './application/contactmoment.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { MeldingIndienen } from './application/melding-indienen.js';
import { PersoonKoppelen } from './application/persoon-koppelen.js';
import type { Medewerker } from './application/poorten.js';

// ADR-0033, aanvulling 2026-12-05 (besluit 2 van plan-vervolg-in-sporen.md), tegen een echte postgres: de zaakopslag
// vertaalt `55P03` naar `MeldingBezet`. Twee echte transacties, zonder pg_sleep (LES-0015): transactie A (de
// beheerrol) neemt een lock die B nodig heeft en blijft open. B is een use case met de echte adapter, als app-rol met
// een korte lock_timeout. De test ziet aan pg_blocking_pids dat B echt op A wacht. B krijgt `MeldingBezet` en schrijft
// één auditregel `<handeling> bezet` in de vorm van `... geweigerd`; verder niets. Daarna rolt A terug. Geen
// Keycloak nodig. ID's en testnummers uniek per run (LES-0011); alle gegevens synthetisch.

const LOCK_TIMEOUT_MS = 1000;
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-ZB-${run}`;
const C1: Medewerker = { id: id('C-een'), gemeente: vlietdorp, rollen: ['consulent'] };
const NU = '2026-12-05T10:00:00.000Z';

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
});

afterAll(async () => {
  await databases?.onModuleDestroy();
  await db?.destroy();
});

/**
 * Een gereserveerd testnummer dat Vlietdorp nog niet als persoon kent; de reeks is klein, dus de test vraagt het na
 * (LES-0011), zoals in `koppelen.integratie.test.ts`.
 */
async function nieuwBsn(): Promise<Bsn> {
  for (let poging = 0; poging < 200; poging += 1) {
    const bsn = willekeurigTestnummer();
    const bekend = await db.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst();
    if (!bekend) return parseBsn(bsn);
  }
  throw new Error('Geen vrij testnummer meer in deze database; gooi het volume weg met pnpm infra:down');
}

/** Een persoon met dit BSN, in de transactie of de verbinding die je meegeeft. */
async function voegPersoonToe(trx: Kysely<Schema> | Transaction<Schema>, bsn: Bsn): Promise<string> {
  const herkomst = (
    await trx.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()
  ).id;
  return (
    await trx
      .insertInto('persoon')
      .values({
        bsn,
        bsn_herkomst: herkomst,
        voornamen: KEES_GEGEVENS.voornamen,
        achternaam: KEES_GEGEVENS.achternaam,
        geboortedatum: KEES_GEGEVENS.geboortedatum,
        straat: KEES_GEGEVENS.straat,
        huisnummer: KEES_GEGEVENS.huisnummer,
        postcode: KEES_GEGEVENS.postcode,
        woonplaats: KEES_GEGEVENS.woonplaats,
        gegevens_herkomst: herkomst,
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
}

const koppelen = (bsn: Bsn) =>
  new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: { [bsn]: KEES_GEGEVENS } }), randomUUID);

/**
 * Transactie A van de beheerrol neemt de lock en blijft open. Dan start B; de test wacht tot pg_blocking_pids laat
 * zien dat een verbinding op A wacht, en daarna op de uitkomst van B. Daarna rolt A terug, ook als de test faalt.
 */
async function terwijlAVasthoudt(
  lock: (a: Transaction<Schema>) => Promise<unknown>,
  b: () => Promise<unknown>,
): Promise<{ fout: unknown; wachtteOpA: boolean }> {
  const a = await db.startTransaction().execute();
  try {
    const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(a);
    const pidVanA = rows[0]?.pid;
    await lock(a);
    let klaar = false;
    const uitkomst = b().then(
      () => undefined,
      (f: unknown) => f,
    );
    void uitkomst.finally(() => {
      klaar = true;
    });
    let wachtteOpA = false;
    while (!klaar && !wachtteOpA) {
      const wachtend = await sql<{ aantal: number }>`
        select count(*)::int as aantal from pg_stat_activity where ${pidVanA} = any(pg_blocking_pids(pid))`.execute(db);
      wachtteOpA = (wachtend.rows[0]?.aantal ?? 0) > 0;
      if (!wachtteOpA) await new Promise((verder) => setTimeout(verder, 10));
    }
    return { fout: await uitkomst, wachtteOpA };
  } finally {
    await a.rollback().execute();
  }
}

const auditVan = (actor: string) =>
  db
    .selectFrom('audit')
    .select(['handeling', 'objecttype', 'object_id', 'actortype', 'doel'])
    .where('actor', '=', actor)
    .orderBy('id')
    .execute();

describe('de zaakopslag bij een lock (ADR-0033, aanvulling 2026-12-05)', () => {
  it('registreren als melding terwijl A hetzelfde contactmoment registreert: MeldingBezet, één auditregel, geen melding', async () => {
    const bsn = await nieuwBsn();
    const persoon = await voegPersoonToe(db, bsn);
    const contactmoment = id('K-registreren');
    await db
      .insertInto('contactmoment')
      .values({
        id: contactmoment,
        kanaal: 'telefoon',
        onderwerp: 'algemene voorziening',
        tijdstip: NU,
        persoon,
        vastgelegd_door: C1.id,
      })
      .execute();
    const meldingVanA = id('M-van-A');
    const meldingVanB = id('M-van-B');

    const { fout, wachtteOpA } = await terwijlAVasthoudt(
      async (a) => {
        await a
          .insertInto('melding')
          .values({
            id: meldingVanA,
            meldingsdatum: '2026-12-05',
            ontvangen_op: NU,
            team: STANDAARDTEAM,
            hulpvraag: null,
            toegewezen_aan: null,
          })
          .execute();
        await a
          .insertInto('contactmomentmelding')
          .values({ contactmoment, melding: meldingVanA, geregistreerd_door: 'beheer', tijdstip: NU })
          .execute();
      },
      () =>
        new ContactmomentRegistreren(
          new ZaakOpslag(databases),
          koppelen(bsn),
          () => meldingVanB,
          () => NU,
          STANDAARDTEAM,
        ).registreer(C1, contactmoment),
    );

    expect(wachtteOpA).toBe(true);
    expect(fout).toBeInstanceOf(MeldingBezet);
    expect(await db.selectFrom('melding').select('id').where('id', 'in', [meldingVanA, meldingVanB]).execute()).toEqual(
      [],
    );
    expect(
      await db
        .selectFrom('contactmomentmelding')
        .select('melding')
        .where('contactmoment', '=', contactmoment)
        .execute(),
    ).toEqual([]);
    expect(await auditVan(C1.id)).toEqual([
      {
        handeling: 'registreren als melding bezet',
        objecttype: 'contactmoment',
        object_id: contactmoment,
        actortype: 'medewerker',
        doel: 'melding ontvangen',
      },
    ]);
  });

  it('een contactmoment met een BSN vastleggen terwijl A de persoon vasthoudt: MeldingBezet, één auditregel', async () => {
    const bsn = await nieuwBsn();
    const persoon = await voegPersoonToe(db, bsn);
    const medewerker: Medewerker = { ...C1, id: id('C-vastleggen') };
    const contactmoment = id('K-vastleggen');

    const { fout, wachtteOpA } = await terwijlAVasthoudt(
      // De vreemde sleutel van `contactmoment` naar `persoon` vraagt een key share-lock; for update houdt die tegen.
      (a) => a.selectFrom('persoon').select('id').where('id', '=', persoon).forUpdate().execute(),
      () =>
        new ContactmomentVastleggen(
          new ZaakOpslag(databases),
          () => NU,
          () => contactmoment,
        ).vastleggen(medewerker, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn }),
    );

    expect(wachtteOpA).toBe(true);
    expect(fout).toBeInstanceOf(MeldingBezet);
    expect(await db.selectFrom('contactmoment').select('id').where('id', '=', contactmoment).execute()).toEqual([]);
    const audit = await auditVan(medewerker.id);
    expect(audit).toEqual([
      {
        handeling: 'contactmoment vastleggen bezet',
        objecttype: 'contactmoment',
        object_id: contactmoment,
        actortype: 'medewerker',
        doel: 'contact vastleggen',
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain(bsn);
  });

  it('melden in het portaal terwijl A een persoon met hetzelfde BSN toevoegt: MeldingBezet, één auditregel', async () => {
    const bsn = await nieuwBsn();
    const inwoner = { id: id('inlog'), gemeente: vlietdorp, rollen: ['inwoner'], bsn };
    const melding = id('M-melden');

    const { fout, wachtteOpA } = await terwijlAVasthoudt(
      // De unieke sleutel op het BSN: B moet wachten of A de persoon commit.
      (a) => voegPersoonToe(a, bsn),
      () =>
        new MeldingIndienen(
          new ZaakOpslag(databases),
          koppelen(bsn),
          () => melding,
          () => NU,
          STANDAARDTEAM,
        ).indienen(inwoner, { melding: { voor: 'zichzelf' }, hulpvraag: 'Synthetische hulpvraag' }),
    );

    expect(wachtteOpA).toBe(true);
    expect(fout).toBeInstanceOf(MeldingBezet);
    expect(await db.selectFrom('melding').select('id').where('id', '=', melding).execute()).toEqual([]);
    expect(await db.selectFrom('persoon').select('id').where('bsn', '=', bsn).execute()).toEqual([]);
    const audit = await auditVan(inwoner.id);
    expect(audit).toEqual([
      {
        handeling: 'melding indienen bezet',
        objecttype: 'melding',
        object_id: melding,
        actortype: 'inlog',
        doel: 'melden',
      },
    ]);
    expect(JSON.stringify(audit)).not.toContain(bsn);
  });

  it('de mail instellen terwijl A de voorkeur van deze persoon vasthoudt: MeldingBezet, één auditregel', async () => {
    const bsn = await nieuwBsn();
    const persoon = await voegPersoonToe(db, bsn);
    const berichten = new Berichten(new PortaalOpslag(databases), new BerichtOpslag(databases), () => NU);

    const { fout, wachtteOpA } = await terwijlAVasthoudt(
      (a) => sql`select pg_advisory_xact_lock(hashtextextended(${`voorkeur:${persoon}`}, 0))`.execute(a),
      () =>
        berichten.stelIn(
          { id: id('inlog-mail'), gemeente: vlietdorp, rollen: ['inwoner'], bsn },
          { wilKennisgeving: false },
        ),
    );

    expect(wachtteOpA).toBe(true);
    expect(fout).toBeInstanceOf(MeldingBezet);
    expect(await db.selectFrom('kennisgevingvoorkeur').select('id').where('persoon', '=', persoon).execute()).toEqual(
      [],
    );
    expect(await auditVan(persoon)).toEqual([
      {
        handeling: 'kennisgeving instellen bezet',
        objecttype: 'kennisgeving',
        object_id: persoon,
        actortype: 'persoon',
        doel: 'eigen zaak volgen',
      },
    ]);
  });
});
