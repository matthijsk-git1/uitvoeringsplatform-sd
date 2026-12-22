import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie, leesKennisgeverConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { KennisgevingOpslag } from './adapters/database/kennisgeving-opslag.js';
import { SmtpMailer } from '../kennisgeving/adapters/smtp/smtp-mailer.js';
import { Kennisgever } from '../kennisgeving/application/kennisgever.js';
import { uiterlijk } from '../kennisgeving/domain/kennisgeving.js';

// De kennisgeving per e-mail tegen de echte database, Keycloak en Mailpit (job omgeving; GC-051 verwachting 2,
// R-021, ADR-0031). De kennisgever draait als de eigen rol kennisgever_<gemeente>; de mail komt aan in
// Mailpit en wordt via de HTTP-API van Mailpit gelezen. Elke test zet zelf de voorkeur, met een eigen adres
// (LES-0011): de testinwoners zijn gedeeld. De tijd is het tijdstip waarop het bericht toegankelijk werd,
// plus een vaste duur.
// Vereist naast de variabelen van de integratietests SMTP_HOST, SMTP_PORT, MAILPIT_URL en
// KENNISGEVER_<NAAM>_PASSWORD.

const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const MAILPIT = process.env['MAILPIT_URL'] ?? '';
const SMTP = { host: process.env['SMTP_HOST'] ?? '', poort: Number(process.env['SMTP_PORT']), tls: false };
const AFZENDER = 'geen-antwoord@uitvoeringsplatform.example';
const PORTAAL_URL = 'http://localhost:5174';
const HULPVRAAG = 'Synthetische hulpvraag voor de kennisgeving';

let databases: GemeenteDatabases;
let kennisgeverDatabases: GemeenteDatabases;
let opslag: KennisgevingOpslag;
let mailer: SmtpMailer;
let kennisgever: Kennisgever;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

async function vraag(methode: string, pad: string, gebruiker: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/**
 * Meldt met instemming en zet daarna de voorkeur met een eigen adres; de kennisgever leest de voorkeur pas
 * in de ronde. Eerst melden: een inwoner die nooit meldde, is nog geen persoon in de gemeente (404).
 */
async function meldMetVoorkeur(gebruiker: string, wilKennisgeving: boolean) {
  const adres = `${gebruiker}.${randomUUID()}@example.org`;
  const gemeld = await vraag('POST', '/portaal/meldingen', gebruiker, {
    hulpvraag: HULPVRAAG,
    melding: { voor: 'zichzelf' },
    instemmingPortaal: true,
  });
  expect(gemeld.status).toBe(201);
  const melding = ((await gemeld.json()) as { id: string }).id;
  expect((await vraag('PUT', '/portaal/kennisgeving', gebruiker, { adres, wilKennisgeving })).status).toBe(200);
  const lijst = (await (await vraag('GET', '/portaal/berichten', gebruiker)).json()) as {
    id: string;
    melding: string;
    toegankelijkOp: string;
  }[];
  const bericht = lijst.find((b) => b.melding === melding);
  if (!bericht) throw new Error('geen bericht bij de melding');
  return { adres, melding, bericht: bericht.id, toegankelijkOp: bericht.toegankelijkOp };
}

const later = (tijdstip: string, minuten: number) => new Date(Date.parse(tijdstip) + minuten * 60_000).toISOString();

async function pogingen(bericht: string) {
  return (
    await kennisgeverDatabases
      .voor(vlietdorp)
      .selectFrom('kennisgevingverzending')
      .select(['tijdstip', 'uitkomst', 'reden', 'voorkeur'])
      .where('bericht', '=', bericht)
      .orderBy('tijdstip')
      .execute()
  ).map((p) => ({ ...p, tijdstip: new Date(p.tijdstip).toISOString() }));
}

interface MailpitBericht {
  ID: string;
  Subject: string;
  To: { Address: string }[];
}

/** De mails in Mailpit aan dit adres; wacht hoogstens 5 seconden tot er `minstens` zijn. */
async function mailsAan(adres: string, minstens = 0): Promise<MailpitBericht[]> {
  const query = encodeURIComponent(`to:"${adres}"`);
  for (let poging = 0; ; poging += 1) {
    const antwoord = await fetch(`${MAILPIT}/api/v1/search?query=${query}`, { signal: AbortSignal.timeout(5000) });
    const { messages } = (await antwoord.json()) as { messages: MailpitBericht[] };
    if (messages.length >= minstens || poging >= 50) return messages;
    await new Promise((klaar) => setTimeout(klaar, 100));
  }
}

/** Een poort waar niets luistert: de mailserver is weg. */
async function dichtePoort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
  const adres = server.address();
  await new Promise((klaar) => server.close(klaar));
  if (adres === null || typeof adres === 'string') throw new Error('geen poort');
  return adres.port;
}

beforeAll(async () => {
  gebruikers = await meldAan([['vlietdorp', 'kees']]);
  databases = new GemeenteDatabases(configuratie);
  kennisgeverDatabases = new GemeenteDatabases(leesKennisgeverConfiguratie(process.env));
  opslag = new KennisgevingOpslag(kennisgeverDatabases);
  mailer = new SmtpMailer({ ...SMTP, afzender: AFZENDER });
  kennisgever = new Kennisgever([opslag], mailer, () => 'Vlietdorp', PORTAAL_URL);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  mailer?.sluit();
  await app?.close();
  await databases?.onModuleDestroy();
  await kennisgeverDatabases?.onModuleDestroy();
});

describe('de kennisgeving per e-mail (GC-051 verwachting 2; R-021, ADR-0031)', () => {
  // Kees kan nog openstaande berichten uit andere tests hebben; de kennisgever stuurt die terecht naar zijn
  // laatste adres. Daarom toetsen de tests op de pogingen bij het eigen bericht, niet op "precies één mail"
  // (LES-0011).
  it('Kees meldt met een adres: binnen 48 uur één verzending en de mail in Mailpit, zonder iets over de zaak', async () => {
    const kees = await meldMetVoorkeur('kees', true);
    const nu = later(kees.toegankelijkOp, 1);

    await kennisgever.ronde(vlietdorp, nu);

    const [poging, ...meer] = await pogingen(kees.bericht);
    expect(meer).toEqual([]);
    expect(poging).toMatchObject({ tijdstip: nu, uitkomst: 'verstuurd', reden: null });
    expect(poging?.voorkeur).toEqual(expect.any(String));
    expect(Date.parse(nu)).toBeLessThanOrEqual(Date.parse(uiterlijk(kees.toegankelijkOp)));

    const mails = await mailsAan(kees.adres, 1);
    expect(mails.length).toBeGreaterThanOrEqual(1);
    for (const mail of mails) {
      expect([mail.Subject, mail.To.map((t) => t.Address)]).toEqual([
        'Er staat een bericht voor u klaar bij gemeente Vlietdorp',
        [kees.adres],
      ]);
    }
    const { Text } = (await (await fetch(`${MAILPIT}/api/v1/message/${mails[0]!.ID}`)).json()) as { Text: string };
    // De link gaat naar het bericht zelf (B-007 art. 2:10 lid 2; ADR-0031, aanvulling 2026-12-05).
    expect(Text).toContain(`${PORTAAL_URL}/berichten/${kees.bericht}`);
    const { voornamen, achternaam } = TESTINWONERS.kees;
    for (const geheim of [HULPVRAAG, kees.melding, voornamen, achternaam]) expect(Text).not.toContain(geheim);

    // Een tweede ronde stuurt niet nog eens.
    await kennisgever.ronde(vlietdorp, later(kees.toegankelijkOp, 30));
    expect(await pogingen(kees.bericht)).toHaveLength(1);
    expect(await mailsAan(kees.adres)).toHaveLength(mails.length);
  });

  it('vanaf 2027-01-01 noemt de mail de soort en de datums uit de momentopname, gelezen als kennisgever (optie b)', async () => {
    const kees = await meldMetVoorkeur('kees', true);
    const bericht = (await (await vraag('GET', `/portaal/berichten/${kees.bericht}`, 'kees')).json()) as {
      inhoud: { onderzoek: { einddatum: string }; persoonlijkPlan: { totEnMet: string } };
    };
    // Een vaste kennisgeving in 2027 (B-007 art. 2:10 lid 2); het bericht zelf is van nu.
    const nu = '2027-01-08T09:01:00.000Z';
    expect(Date.parse(nu)).toBeGreaterThan(Date.parse(kees.toegankelijkOp));

    await kennisgever.ronde(vlietdorp, nu);

    expect(await pogingen(kees.bericht)).toEqual([expect.objectContaining({ tijdstip: nu, uitkomst: 'verstuurd' })]);
    const [mail] = await mailsAan(kees.adres, 1);
    const { Text } = (await (await fetch(`${MAILPIT}/api/v1/message/${mail!.ID}`)).json()) as { Text: string };
    const lang = (datum: string) =>
      new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(`${datum}T00:00:00Z`),
      );
    expect(Text).toContain('Wat het is: Bevestiging dat wij uw melding voor ondersteuning hebben ontvangen.');
    expect(Text).toContain(`uiterlijk op ${lang(bericht.inhoud.onderzoek.einddatum)} klaar`);
    expect(Text).toContain(`in elk geval tot en met ${lang(bericht.inhoud.persoonlijkPlan.totEnMet)}`);
    expect(Text).toContain(`${PORTAAL_URL}/berichten/${kees.bericht}`);
    const { voornamen, achternaam } = TESTINWONERS.kees;
    for (const geheim of [HULPVRAAG, kees.melding, voornamen, achternaam]) expect(Text).not.toContain(geheim);
  });

  it('V-KG5: een bericht bij het verslag; vanaf 2027-01-01 noemt de mail het verslag, gelezen als kennisgever', async () => {
    const kees = await meldMetVoorkeur('kees', true);
    // Een verstrekte versie met haar bericht, zoals VerslagVerstrekken ze in één transactie schrijft (migratie 0025).
    const db = databases.voor(vlietdorp);
    const { persoon } = await db
      .selectFrom('bericht')
      .select('persoon')
      .where('id', '=', kees.bericht)
      .executeTakeFirstOrThrow();
    const verslag = `V-${randomUUID()}`;
    const bericht = `B-${randomUUID()}`;
    const verstrektOp = later(kees.toegankelijkOp, 1);
    await db.transaction().execute(async (trx) => {
      await trx.insertInto('verslag').values({ id: verslag, melding: kees.melding }).execute();
      await trx
        .insertInto('verslagversie')
        .values({ verslag, versie: 1, verstrekt_op: verstrektOp, verstrekt_aan: persoon, verstrekt_door: 'C-15' })
        .execute();
      await trx
        .insertInto('bericht')
        .values({
          id: bericht,
          persoon,
          melding: kees.melding,
          soort: 'verslag',
          inhoud: JSON.stringify({ verslag, versie: 1, verstrektOp }),
          toegankelijk_op: verstrektOp,
          verslag,
          versie: 1,
        })
        .execute();
    });

    await kennisgever.ronde(vlietdorp, '2027-01-12T10:01:00.000Z');

    expect(await pogingen(bericht)).toEqual([expect.objectContaining({ uitkomst: 'verstuurd' })]);
    const mails = await mailsAan(kees.adres, 2);
    const teksten = await Promise.all(
      mails.map(
        async (m) => ((await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()) as { Text: string }).Text,
      ),
    );
    const Text = teksten.find((t) => t.includes(`/berichten/${bericht}`)) ?? '';
    expect(Text).toContain('Wat het is: Het verslag van het onderzoek naar uw situatie (Wmo 2015, art. 2.3.2 lid 8).');
    expect(Text).toContain('U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).');
    expect(Text).not.toContain('Termijn:');
    for (const geheim of [HULPVRAAG, kees.melding, verslag]) expect(Text).not.toContain(geheim);
  });

  it('elke poging een auditregel van de kennisgever op het bericht; het adres staat nergens in de audit', async () => {
    const kees = await meldMetVoorkeur('kees', true);
    await kennisgever.ronde(vlietdorp, later(kees.toegankelijkOp, 1));

    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', kees.bericht)
      .where('actor', '=', 'kennisgever')
      .execute();
    expect(regels).toEqual([
      {
        actor: 'kennisgever',
        actortype: 'systeem',
        handeling: 'kennisgeving sturen',
        objecttype: 'bericht',
        doel: 'kennisgeving sturen',
      },
    ]);
    const { rows } = await sql<{ aantal: string }>`
      select count(*) as aantal from audit
      where concat_ws(' ', actor, handeling, objecttype, object_id, doel) like ${`%${kees.adres}%`}`.execute(
      databases.voor(vlietdorp),
    );
    expect(rows[0]?.aantal).toBe('0');
  });

  // Alleen Kees: melden met instemming blijft staan, en andere tests rekenen erop dat Marieke nooit instemde
  // (LES-0011).
  it('Kees is afgemeld: geen mail, een poging "niet verstuurd" met reden afgemeld', async () => {
    const kees = await meldMetVoorkeur('kees', false);

    await kennisgever.ronde(vlietdorp, later(kees.toegankelijkOp, 1));

    expect(await pogingen(kees.bericht)).toEqual([
      expect.objectContaining({ uitkomst: 'niet verstuurd', reden: 'afgemeld' }),
    ]);
    expect(await mailsAan(kees.adres)).toEqual([]);
  });

  it('de mailserver is weg: "mislukt", niet opnieuw binnen 5 minuten, daarna wel en dan verstuurd', async () => {
    const kees = await meldMetVoorkeur('kees', true);
    const weg = new SmtpMailer({ host: '127.0.0.1', poort: await dichtePoort(), tls: false, afzender: AFZENDER });
    const zonderMailserver = new Kennisgever([opslag], weg, () => 'Vlietdorp', PORTAAL_URL);
    const begin = later(kees.toegankelijkOp, 1);

    await zonderMailserver.ronde(vlietdorp, begin);
    weg.sluit();
    await kennisgever.ronde(vlietdorp, later(begin, 4));
    await kennisgever.ronde(vlietdorp, later(begin, 5));

    expect((await pogingen(kees.bericht)).map((p) => [p.tijdstip, p.uitkomst, p.reden])).toEqual([
      [begin, 'mislukt', 'mailserver'],
      [later(begin, 5), 'verstuurd', null],
    ]);
    expect((await mailsAan(kees.adres, 1)).length).toBeGreaterThanOrEqual(1);
  });

  it('twee kennisgevers tegelijk: wie het slot niet krijgt, doet niets met dat bericht', async () => {
    const bericht = `B-slot-${randomUUID()}`;
    let binnen!: () => void;
    const slotGenomen = new Promise<void>((klaar) => (binnen = klaar));
    let los!: () => void;
    const vrijgeven = new Promise<void>((klaar) => (los = klaar));

    const eerste = opslag.metSlot(vlietdorp, bericht, async () => {
      binnen();
      await vrijgeven;
      return 'eerste';
    });
    await slotGenomen;
    expect(await opslag.metSlot(vlietdorp, bericht, async () => 'tweede')).toBeUndefined();
    los();
    expect(await eerste).toBe('eerste');
    expect(await opslag.metSlot(vlietdorp, bericht, async () => 'derde')).toBe('derde');
  });
});

// KG9 (ADR-0031, aanvulling 2026-11-14): na een herstel geen mail tot de voorkeur opnieuw is ingesteld. De
// markering zet hier de beheerrol, zoals het herstel; de echte herstel-cli toetst scripts/ci/test-herstel-schema.sh.
// Kees zet daarna zelf een nieuwe voorkeur, zodat de markering niet blijft staan (LES-0011).
describe('na een herstel: geen mail tot de voorkeur opnieuw is ingesteld (KG9)', () => {
  it('gemarkeerd: "niet verstuurd" met reden opnieuw instellen; na PUT /portaal/kennisgeving weer mail', async () => {
    const kees = await meldMetVoorkeur('kees', true);
    const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
    if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
    const beheer = leesBeheerConfiguratie(process.env);
    const db = maakPostgresDatabase(
      {
        host: configuratie.host,
        poort: configuratie.poort,
        database: verbinding.database,
        gebruiker: beheer.gebruiker,
        wachtwoord: beheer.wachtwoord,
      },
      vlietdorp,
    );
    try {
      const { persoon } = await db
        .selectFrom('bericht')
        .select('persoon')
        .where('id', '=', kees.bericht)
        .executeTakeFirstOrThrow();
      const laatste = await db
        .selectFrom('kennisgevingvoorkeur')
        .select('id')
        .where('persoon', '=', persoon)
        .orderBy('tijdstip', 'desc')
        .orderBy('id', 'desc')
        .executeTakeFirstOrThrow();
      const herstelbericht = `B-HERSTEL-${randomUUID()}`;
      await db
        .insertInto('bericht')
        .values({
          id: herstelbericht,
          persoon,
          melding: null,
          soort: 'voorkeur opnieuw instellen',
          inhoud: JSON.stringify({ tekst: 'Synthetisch' }),
          toegankelijk_op: kees.toegankelijkOp,
        })
        .execute();
      await db
        .insertInto('kennisgeving_opnieuw_instellen')
        .values({ persoon, voorkeur: laatste.id, bericht: herstelbericht, tijdstip: kees.toegankelijkOp })
        .execute();
    } finally {
      await db.destroy();
    }

    const voorkeur = (await (await vraag('GET', '/portaal/kennisgeving', 'kees')).json()) as Record<string, unknown>;
    expect(voorkeur).toEqual({ adres: kees.adres, wilKennisgeving: true, opnieuwInstellen: true });

    await kennisgever.ronde(vlietdorp, later(kees.toegankelijkOp, 1));
    expect(await pogingen(kees.bericht)).toEqual([
      expect.objectContaining({ uitkomst: 'niet verstuurd', reden: 'opnieuw instellen' }),
    ]);
    expect(await mailsAan(kees.adres)).toEqual([]);

    // Opnieuw ingesteld, hier met hetzelfde adres: de markering geldt niet meer.
    const opnieuw = await vraag('PUT', '/portaal/kennisgeving', 'kees', { adres: kees.adres, wilKennisgeving: true });
    expect(await opnieuw.json()).toEqual({ adres: kees.adres, wilKennisgeving: true, opnieuwInstellen: false });
    const nieuw = await meldMetVoorkeur('kees', true);
    await kennisgever.ronde(vlietdorp, later(nieuw.toegankelijkOp, 1));
    expect(await pogingen(nieuw.bericht)).toEqual([expect.objectContaining({ uitkomst: 'verstuurd' })]);
    expect(await mailsAan(nieuw.adres, 1)).toHaveLength(1);
  });

  it('het bericht van het herstel staat in de berichten van Kees, zonder melding', async () => {
    const lijst = (await (await vraag('GET', '/portaal/berichten', 'kees')).json()) as {
      soort: string;
      melding: string | null;
    }[];
    expect(lijst).toContainEqual(expect.objectContaining({ soort: 'voorkeur opnieuw instellen', melding: null }));
  });
});

describe('de rol kennisgever_<gemeente> (ADR-0031): alleen wat de kennisgever nodig heeft', () => {
  const geweigerd = async (query: ReturnType<typeof sql>) =>
    expect(query.execute(kennisgeverDatabases.voor(vlietdorp))).rejects.toThrow(/permission denied/);

  it('leest van een bericht alleen wie, wanneer, de soort, de twee datums en de versie, niet de inhoud (0024, 0025)', async () => {
    await expect(
      sql`select id, persoon, toegankelijk_op, soort, onderzoek_tot, plan_tot, versie from bericht limit 1`.execute(
        kennisgeverDatabases.voor(vlietdorp),
      ),
    ).resolves.toBeDefined();
    await geweigerd(sql`select melding from bericht limit 1`);
    await geweigerd(sql`select inhoud from bericht limit 1`);
    await geweigerd(sql`select verslag from bericht limit 1`);
    await geweigerd(sql`select * from bericht limit 1`);
  });

  it('leest geen melding, persoon, verslag of audit', async () => {
    await geweigerd(sql`select id from melding limit 1`);
    await geweigerd(sql`select bsn from persoon limit 1`);
    await geweigerd(sql`select * from verslag limit 1`);
    await geweigerd(sql`select * from audit limit 1`);
  });

  it('leest geen namen van medewerkers, teams of lidmaatschappen (ADR-0034)', async () => {
    await geweigerd(sql`select weergavenaam from medewerker limit 1`);
    await geweigerd(sql`select * from team limit 1`);
    await geweigerd(sql`select * from teamlid limit 1`);
  });

  it('wijzigt of verwijdert geen poging, voorkeur of bericht, en maakt geen bericht', async () => {
    await geweigerd(sql`update kennisgevingverzending set uitkomst = 'verstuurd'`);
    await geweigerd(sql`delete from kennisgevingverzending`);
    await geweigerd(sql`update kennisgevingvoorkeur set adres = null`);
    await geweigerd(sql`delete from bericht`);
    await geweigerd(
      sql`insert into bericht (id, persoon, melding, soort, inhoud, toegankelijk_op)
          values ('B-x', 'P-x', 'M-x', 'ontvangstbevestiging', '{}', now())`,
    );
  });

  it('leest van een markering na een herstel alleen persoon en voorkeur, en voegt er geen toe (KG9)', async () => {
    await expect(
      sql`select persoon, voorkeur from kennisgeving_opnieuw_instellen limit 1`.execute(
        kennisgeverDatabases.voor(vlietdorp),
      ),
    ).resolves.toBeDefined();
    await geweigerd(sql`select bericht from kennisgeving_opnieuw_instellen limit 1`);
    await geweigerd(
      sql`insert into kennisgeving_opnieuw_instellen (persoon, voorkeur, bericht, tijdstip)
          values ('P-x', null, 'B-x', now())`,
    );
    await geweigerd(sql`delete from kennisgeving_opnieuw_instellen`);
  });

  it('draait als kennisgever_vlietdorp in de eigen database', async () => {
    const { rows } = await sql<{ rol: string; db: string }>`
      select current_user as rol, current_database() as db`.execute(kennisgeverDatabases.voor(vlietdorp));
    expect(rows[0]).toEqual({ rol: 'kennisgever_vlietdorp', db: 'gemeente_vlietdorp' });
  });
});
