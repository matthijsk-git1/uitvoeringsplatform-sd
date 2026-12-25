import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { vandaagInNederland } from '../klok.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { TESTBSN_ONBEKEND, TESTNUMMER_ZONDER_ELFPROEF } from '../testhulp/bsn.testhulp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Het portaal tegen de echte Keycloak en database (job omgeving; ADR-0025). Kees en Marieke zijn
// testinwoners van Vlietdorp, Anita van Heuvelstad: personen uit de testset van RvIG, met de nummers uit de tabel
// met testinwoners, de realms en de gesimuleerde BRP. Herhaalbaar: een persoon kan van een vorige run al bestaan.
const BSN_KEES: string = TESTINWONERS.kees.bsn;
const BSN_MARIEKE: string = TESTINWONERS.marieke.bsn;

const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

const log: string[] = [];
const vanger: LoggerService = {
  log: (m: unknown) => void log.push(String(m)),
  error: (m: unknown, ...rest: unknown[]) => void log.push([m, ...rest].map(String).join(' ')),
  warn: (m: unknown) => void log.push(String(m)),
  debug: (m: unknown) => void log.push(String(m)),
  verbose: (m: unknown) => void log.push(String(m)),
};

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const urls: string[] = [];

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'marieke'],
    ['vlietdorp', 'fatima'],
    ['heuvelstad', 'anita'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: vanger });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

async function vraag(pad: string, gebruiker: string, body?: unknown): Promise<Response> {
  urls.push(pad);
  return fetch(`${basis}${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const persoonMet = async (bsn: string) =>
  (await databases.voor(vlietdorp).selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst())?.id;
const auditVan = (melding: string) =>
  databases.voor(vlietdorp).selectFrom('audit').selectAll().where('object_id', '=', melding).orderBy('id').execute();

let meldingVanKees = '';
let meldingNamensKees = '';

describe('portaal (ADR-0025, R-007)', () => {
  it('Kees meldt voor zichzelf: 201, Kees is de cliënt en de actor van melding indienen', async () => {
    const antwoord = await vraag('/portaal/meldingen', 'kees', {
      hulpvraag: 'Synthetische hulpvraag: hulp bij het huishouden',
      melding: { voor: 'zichzelf' },
    });

    expect(antwoord.status).toBe(201);
    const ingediend = (await antwoord.json()) as {
      id: string;
      domein: string;
      status: string;
      bevestiging: { regel: string };
    };
    expect(ingediend).toMatchObject({ domein: 'wmo', status: 'nieuw' });
    expect(ingediend.bevestiging.regel).toBe('R-008');
    meldingVanKees = ingediend.id;

    const kees = await persoonMet(BSN_KEES);
    expect(kees).toBeDefined();
    const betrokken = await databases
      .voor(vlietdorp)
      .selectFrom('betrokkenheid')
      .select(['persoon', 'rol'])
      .where('melding', '=', meldingVanKees)
      .execute();
    expect(betrokken).toEqual([{ persoon: kees, rol: 'cliënt' }]);
    const indienen = (await auditVan(meldingVanKees)).filter((r) => r.handeling === 'melding indienen');
    expect(indienen).toMatchObject([{ actor: kees, actortype: 'persoon', objecttype: 'melding', doel: 'melden' }]);
  });

  it('de melding bewaart het exacte ontvangsttijdstip, met de meldingsdatum in Nederlandse tijd (R-001)', async () => {
    const melding = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select(['meldingsdatum', 'ontvangen_op'])
      .where('id', '=', meldingVanKees)
      .executeTakeFirstOrThrow();

    expect(melding.ontvangen_op).toBeInstanceOf(Date);
    expect(vandaagInNederland(melding.ontvangen_op ?? undefined)).toBe(melding.meldingsdatum);
  });

  it('dezelfde inzending vijf keer tegelijk en daarna nog eens: één melding, met de herhalingen in de audit (GC-205, ADR-0046)', async () => {
    const inzending = randomUUID();
    const body = {
      hulpvraag: 'Synthetische hulpvraag: hulp bij het huishouden',
      melding: { voor: 'zichzelf', inzending },
      instemmingPortaal: true,
    };
    const antwoorden = await Promise.all(Array.from({ length: 5 }, () => vraag('/portaal/meldingen', 'kees', body)));
    antwoorden.push(await vraag('/portaal/meldingen', 'kees', body));

    expect(antwoorden.map((a) => a.status)).toEqual(antwoorden.map(() => 201));
    const lichamen = (await Promise.all(antwoorden.map((a) => a.json()))) as { id: string }[];
    const id = lichamen[0]?.id ?? '';
    for (const lichaam of lichamen) expect(lichaam).toEqual(lichamen[0]);
    const db = databases.voor(vlietdorp);
    expect(await db.selectFrom('melding').select('id').where('inzending', '=', inzending).execute()).toEqual([{ id }]);
    expect(await db.selectFrom('bericht').select('id').where('melding', '=', id).execute()).toHaveLength(1);
    const regels = (await auditVan(id)).map((r) => r.handeling).filter((h) => h.startsWith('melding indienen'));
    expect(regels.sort()).toEqual(['melding indienen', ...Array<string>(5).fill('melding indienen herhaald')]);

    const anders = await vraag('/portaal/meldingen', 'kees', { ...body, hulpvraag: 'Synthetisch: iets anders' });
    const vanMarieke = await vraag('/portaal/meldingen', 'marieke', body);
    expect([anders.status, vanMarieke.status]).toEqual([409, 409]);
    const weigering = await anders.json();
    expect(weigering).toMatchObject({ reden: 'al ontvangen' });
    expect(await vanMarieke.json()).toEqual(weigering);
    expect((await auditVan(id)).filter((r) => r.handeling === 'melding indienen geweigerd')).toHaveLength(1);

    // In de andere gemeente zegt de sleutel niets: daar is het een nieuwe melding.
    const inHeuvelstad = await vraag('/portaal/meldingen', 'anita', body);
    expect(inHeuvelstad.status).toBe(201);
    expect(((await inHeuvelstad.json()) as { id: string }).id).not.toBe(id);
  });

  it('een sleutel die geen UUID is, of een sleutel bij een melding namens een ander: 400', async () => {
    const hulpvraag = 'Synthetisch';
    for (const melding of [
      { voor: 'zichzelf', inzending: 'geen-uuid' },
      { voor: 'ander', inzending: randomUUID(), cliënt: { bsn: BSN_KEES } },
    ]) {
      expect((await vraag('/portaal/meldingen', 'marieke', { hulpvraag, melding })).status).toBe(400);
    }
  });

  it('Marieke meldt namens Kees: Marieke is melder namens, Kees de cliënt, er komt niemand bij', async () => {
    const kees = await persoonMet(BSN_KEES);
    const antwoord = await vraag('/portaal/meldingen', 'marieke', {
      hulpvraag: 'Synthetische hulpvraag over Kees',
      melding: { voor: 'ander', cliënt: { bsn: BSN_KEES } },
    });

    expect(antwoord.status).toBe(201);
    meldingNamensKees = ((await antwoord.json()) as { id: string }).id;
    const marieke = await persoonMet(BSN_MARIEKE);
    const betrokken = await databases
      .voor(vlietdorp)
      .selectFrom('betrokkenheid')
      .select(['persoon', 'rol'])
      .where('melding', '=', meldingNamensKees)
      .orderBy('rol')
      .execute();
    expect(betrokken).toEqual([
      { persoon: kees, rol: 'cliënt' },
      { persoon: marieke, rol: 'melder namens' },
    ]);
  });

  it('Marieke mag de inhoud niet zien: 404 en een auditregel; Kees wel', async () => {
    const marieke = await persoonMet(BSN_MARIEKE);

    expect((await vraag(`/portaal/meldingen/${meldingNamensKees}`, 'marieke')).status).toBe(404);
    const geweigerd = (await auditVan(meldingNamensKees)).filter((r) => r.handeling === 'raadplegen geweigerd');
    expect(geweigerd).toMatchObject([{ actor: marieke, actortype: 'persoon', doel: 'eigen zaak volgen' }]);

    const bijKees = await vraag(`/portaal/meldingen/${meldingNamensKees}`, 'kees');
    expect(bijKees.status).toBe(200);
    expect(await bijKees.json()).toMatchObject({
      id: meldingNamensKees,
      hulpvraag: 'Synthetische hulpvraag over Kees',
    });
  });

  it('Kees ziet in de lijst beide meldingen waarin Kees cliënt is, Marieke geen van beide', async () => {
    const kees = await persoonMet(BSN_KEES);

    const lijst = await vraag('/portaal/meldingen', 'kees');
    expect(lijst.status).toBe(200);
    const ids = ((await lijst.json()) as { id: string }[]).map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining([meldingVanKees, meldingNamensKees]));
    const geraadpleegd = (await auditVan(meldingNamensKees)).filter(
      (r) => r.handeling === 'raadplegen' && r.actor === kees && r.doel === 'eigen zaak volgen',
    );
    expect(geraadpleegd.length).toBeGreaterThan(0);

    const bijMarieke = ((await (await vraag('/portaal/meldingen', 'marieke')).json()) as { id: string }[]).map(
      (m) => m.id,
    );
    expect(bijMarieke).not.toContain(meldingNamensKees);
    expect(bijMarieke).not.toContain(meldingVanKees);
  });

  it('Kees ziet de eigen gegevens uit de BRP, met een auditregel raadplegen met doel melden', async () => {
    const kees = await persoonMet(BSN_KEES);
    const voor = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select('id')
      .where('object_id', '=', kees ?? '')
      .where('doel', '=', 'melden')
      .execute();

    const antwoord = await vraag('/portaal/mijn-gegevens', 'kees');

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({
      voornamen: TESTINWONERS.kees.voornamen,
      achternaam: TESTINWONERS.kees.achternaam,
      herkomst: 'brp',
    });
    const na = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .selectAll()
      .where('object_id', '=', kees ?? '')
      .where('doel', '=', 'melden')
      .execute();
    expect(na).toHaveLength(voor.length + 1);
    expect(na.at(-1)).toMatchObject({
      actor: kees,
      actortype: 'persoon',
      handeling: 'raadplegen',
      objecttype: 'persoon',
    });
  });

  it('GET /ik voor een inwoner: gemeente en rollen, zonder BSN', async () => {
    const antwoord = await vraag('/ik', 'kees');

    expect(antwoord.status).toBe(200);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toMatchObject({ gemeente: 'vlietdorp', rollen: expect.arrayContaining(['inwoner']) });
    expect(tekst).not.toContain(BSN_KEES);
  });

  it('een opgegeven BSN dat de BRP niet kent: 422, geen melding en geen persoon, wel één auditregel (#290)', async () => {
    const onbekend = TESTBSN_ONBEKEND;
    const voor = await databases.voor(vlietdorp).selectFrom('melding').select('id').execute();
    const marieke = gebruikers['marieke']?.id ?? '';
    const geweigerd = () =>
      databases
        .voor(vlietdorp)
        .selectFrom('audit')
        .selectAll()
        .where('actor', '=', marieke)
        .where('handeling', '=', 'melding indienen geweigerd')
        .orderBy('id')
        .execute();
    const geweigerdVoor = await geweigerd();

    const antwoord = await vraag('/portaal/meldingen', 'marieke', {
      hulpvraag: 'x',
      melding: { voor: 'ander', cliënt: { bsn: onbekend } },
    });

    expect(antwoord.status).toBe(422);
    expect(await antwoord.text()).not.toContain(onbekend);
    expect(await persoonMet(onbekend)).toBeUndefined();
    expect(await databases.voor(vlietdorp).selectFrom('melding').select('id').execute()).toHaveLength(voor.length);
    const geweigerdNa = await geweigerd();
    expect(geweigerdNa).toHaveLength(geweigerdVoor.length + 1);
    expect(geweigerdNa.at(-1)).toMatchObject({
      actor: marieke,
      actortype: 'inlog',
      objecttype: 'melding',
      doel: 'melden',
    });
    expect(JSON.stringify(geweigerdNa.at(-1))).not.toContain(onbekend);
  });

  it('een opgegeven nummer dat de elfproef niet haalt: 400, geen melding en geen persoon', async () => {
    const voor = await databases.voor(vlietdorp).selectFrom('melding').select('id').execute();

    const antwoord = await vraag('/portaal/meldingen', 'marieke', {
      hulpvraag: 'x',
      melding: { voor: 'ander', cliënt: { bsn: TESTNUMMER_ZONDER_ELFPROEF } },
    });

    expect(antwoord.status).toBe(400);
    expect(await antwoord.text()).not.toContain(TESTNUMMER_ZONDER_ELFPROEF);
    expect(await persoonMet(TESTNUMMER_ZONDER_ELFPROEF)).toBeUndefined();
    expect(await databases.voor(vlietdorp).selectFrom('melding').select('id').execute()).toHaveLength(voor.length);
  });

  it('Heuvelstad zette melden namens een ander niet aan: 422, ook bij een onbekend BSN, met één auditregel (GC-222)', async () => {
    const anita = gebruikers['anita']?.id ?? '';
    const db = databases.voor(heuvelstad);
    const geweigerd = () =>
      db
        .selectFrom('audit')
        .select(['actortype', 'objecttype', 'object_id', 'doel'])
        .where('actor', '=', anita)
        .where('handeling', '=', 'melding indienen geweigerd')
        .orderBy('id')
        .execute();
    const voor = (await geweigerd()).length;

    const antwoorden = [];
    for (const bsn of [BSN_KEES, TESTBSN_ONBEKEND]) {
      const antwoord = await vraag('/portaal/meldingen', 'anita', {
        hulpvraag: 'x',
        melding: { voor: 'ander', cliënt: { bsn } },
      });
      expect(antwoord.status).toBe(422);
      antwoorden.push(await antwoord.text());
    }

    expect(antwoorden[0]).toBe(antwoorden[1]);
    expect(JSON.parse(antwoorden[0] ?? '')).toMatchObject({
      reden: 'melden namens een ander kan niet in deze gemeente',
    });
    const regels = (await geweigerd()).slice(voor);
    expect(regels).toHaveLength(2);
    expect(regels[0]).toMatchObject({ actortype: 'inlog', objecttype: 'melding', doel: 'melden' });
    const ids = regels.map((r) => r.object_id);
    expect(await db.selectFrom('melding').select('id').where('id', 'in', ids).execute()).toEqual([]);
  });

  it('een inwoner van Heuvelstad ziet de melding van Vlietdorp niet, en Vlietdorp krijgt geen auditregel', async () => {
    const voor = (await auditVan(meldingVanKees)).length;

    expect((await vraag(`/portaal/meldingen/${meldingVanKees}`, 'anita')).status).toBe(404);
    const bijAnita = ((await (await vraag('/portaal/meldingen', 'anita')).json()) as { id: string }[]).map((m) => m.id);
    expect(bijAnita).not.toContain(meldingVanKees);
    expect(await auditVan(meldingVanKees)).toHaveLength(voor);
  });

  it('een consulent mag niet in het portaal, een inwoner niet op de routes van de werkplek', async () => {
    expect(
      (await vraag('/portaal/meldingen', 'fatima', { hulpvraag: 'x', melding: { voor: 'zichzelf' } })).status,
    ).toBe(403);
    expect((await vraag(`/portaal/meldingen/${meldingVanKees}`, 'fatima')).status).toBe(403);
    expect((await vraag(`/meldingen/${meldingVanKees}`, 'kees')).status).toBe(403);
    expect((await vraag('/werkvoorraad', 'kees')).status).toBe(403);
    expect((await vraag('/portaal/meldingen', 'fatima')).status).toBe(403);
    expect((await vraag('/portaal/mijn-gegevens', 'fatima')).status).toBe(403);
  });

  it('geen BSN in een URL, een applicatielog of een auditregel (V10)', async () => {
    const audit = [...(await auditVan(meldingVanKees)), ...(await auditVan(meldingNamensKees))];
    const personen = await Promise.all([persoonMet(BSN_KEES), persoonMet(BSN_MARIEKE)]);
    const persoonsregels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .selectAll()
      .where(
        'object_id',
        'in',
        personen.filter((p): p is string => p !== undefined),
      )
      .execute();

    for (const bsn of [BSN_KEES, BSN_MARIEKE]) {
      expect(urls.join('\n')).not.toContain(bsn);
      expect(log.join('\n')).not.toContain(bsn);
      expect(JSON.stringify([...audit, ...persoonsregels])).not.toContain(bsn);
    }
  });
});
