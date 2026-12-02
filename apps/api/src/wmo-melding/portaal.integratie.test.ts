import 'reflect-metadata';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { vandaagInNederland } from '../klok.js';
import { TESTBSN_A, TESTBSN_B, synthetischNummer } from '../testhulp/bsn.testhulp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Het portaal tegen de echte Keycloak en database (job omgeving; ADR-0025). Sam en Noor zijn
// testinwoners van Vlietdorp, Lotte van Heuvelstad, met de synthetische nummers uit de realms en de
// gesimuleerde BRP (SYNTHETISCHE_BRP). Herhaalbaar: een persoon kan van een vorige run al bestaan.
const BSN_SAM = TESTBSN_A;
const BSN_NOOR = TESTBSN_B;

const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);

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
    ['vlietdorp', 'sam'],
    ['vlietdorp', 'noor'],
    ['vlietdorp', 'fatima'],
    ['heuvelstad', 'lotte'],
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

let meldingVanSam = '';
let meldingNamensSam = '';

describe('portaal (ADR-0025, R-007)', () => {
  it('Sam meldt voor zichzelf: 201, Sam is de cliënt en de actor van melding indienen', async () => {
    const antwoord = await vraag('/portaal/meldingen', 'sam', {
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
    meldingVanSam = ingediend.id;

    const sam = await persoonMet(BSN_SAM);
    expect(sam).toBeDefined();
    const betrokken = await databases
      .voor(vlietdorp)
      .selectFrom('betrokkenheid')
      .select(['persoon', 'rol'])
      .where('melding', '=', meldingVanSam)
      .execute();
    expect(betrokken).toEqual([{ persoon: sam, rol: 'cliënt' }]);
    const indienen = (await auditVan(meldingVanSam)).filter((r) => r.handeling === 'melding indienen');
    expect(indienen).toMatchObject([{ actor: sam, actortype: 'persoon', objecttype: 'melding', doel: 'melden' }]);
  });

  it('de melding bewaart het exacte ontvangsttijdstip, met de meldingsdatum in Nederlandse tijd (R-001)', async () => {
    const melding = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select(['meldingsdatum', 'ontvangen_op'])
      .where('id', '=', meldingVanSam)
      .executeTakeFirstOrThrow();

    expect(melding.ontvangen_op).toBeInstanceOf(Date);
    expect(vandaagInNederland(melding.ontvangen_op ?? undefined)).toBe(melding.meldingsdatum);
  });

  it('Noor meldt namens Sam: Noor is melder namens, Sam de cliënt, er komt niemand bij', async () => {
    const sam = await persoonMet(BSN_SAM);
    const antwoord = await vraag('/portaal/meldingen', 'noor', {
      hulpvraag: 'Synthetische hulpvraag over Sam',
      melding: { voor: 'ander', cliënt: { bsn: BSN_SAM } },
    });

    expect(antwoord.status).toBe(201);
    meldingNamensSam = ((await antwoord.json()) as { id: string }).id;
    const noor = await persoonMet(BSN_NOOR);
    const betrokken = await databases
      .voor(vlietdorp)
      .selectFrom('betrokkenheid')
      .select(['persoon', 'rol'])
      .where('melding', '=', meldingNamensSam)
      .orderBy('rol')
      .execute();
    expect(betrokken).toEqual([
      { persoon: sam, rol: 'cliënt' },
      { persoon: noor, rol: 'melder namens' },
    ]);
  });

  it('Noor mag de inhoud niet zien: 404 en een auditregel; Sam wel', async () => {
    const noor = await persoonMet(BSN_NOOR);

    expect((await vraag(`/portaal/meldingen/${meldingNamensSam}`, 'noor')).status).toBe(404);
    const geweigerd = (await auditVan(meldingNamensSam)).filter((r) => r.handeling === 'raadplegen geweigerd');
    expect(geweigerd).toMatchObject([{ actor: noor, actortype: 'persoon', doel: 'eigen zaak volgen' }]);

    const bijSam = await vraag(`/portaal/meldingen/${meldingNamensSam}`, 'sam');
    expect(bijSam.status).toBe(200);
    expect(await bijSam.json()).toMatchObject({ id: meldingNamensSam, hulpvraag: 'Synthetische hulpvraag over Sam' });
  });

  it('Sam ziet in de lijst beide meldingen waarin Sam cliënt is, Noor geen van beide', async () => {
    const sam = await persoonMet(BSN_SAM);

    const lijst = await vraag('/portaal/meldingen', 'sam');
    expect(lijst.status).toBe(200);
    const ids = ((await lijst.json()) as { id: string }[]).map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining([meldingVanSam, meldingNamensSam]));
    const geraadpleegd = (await auditVan(meldingNamensSam)).filter(
      (r) => r.handeling === 'raadplegen' && r.actor === sam && r.doel === 'eigen zaak volgen',
    );
    expect(geraadpleegd.length).toBeGreaterThan(0);

    const bijNoor = ((await (await vraag('/portaal/meldingen', 'noor')).json()) as { id: string }[]).map((m) => m.id);
    expect(bijNoor).not.toContain(meldingNamensSam);
    expect(bijNoor).not.toContain(meldingVanSam);
  });

  it('Sam ziet de eigen gegevens uit de BRP, met een auditregel raadplegen met doel melden', async () => {
    const sam = await persoonMet(BSN_SAM);
    const voor = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select('id')
      .where('object_id', '=', sam ?? '')
      .where('doel', '=', 'melden')
      .execute();

    const antwoord = await vraag('/portaal/mijn-gegevens', 'sam');

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toMatchObject({ voornamen: 'Sam', achternaam: 'Jansen', herkomst: 'brp' });
    const na = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .selectAll()
      .where('object_id', '=', sam ?? '')
      .where('doel', '=', 'melden')
      .execute();
    expect(na).toHaveLength(voor.length + 1);
    expect(na.at(-1)).toMatchObject({
      actor: sam,
      actortype: 'persoon',
      handeling: 'raadplegen',
      objecttype: 'persoon',
    });
  });

  it('GET /ik voor een inwoner: gemeente en rollen, zonder BSN', async () => {
    const antwoord = await vraag('/ik', 'sam');

    expect(antwoord.status).toBe(200);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toMatchObject({ gemeente: 'vlietdorp', rollen: expect.arrayContaining(['inwoner']) });
    expect(tekst).not.toContain(BSN_SAM);
  });

  it('een opgegeven BSN dat de BRP niet kent: 422, geen melding en geen persoon', async () => {
    const onbekend = synthetischNummer();
    const voor = await databases.voor(vlietdorp).selectFrom('melding').select('id').execute();

    const antwoord = await vraag('/portaal/meldingen', 'noor', {
      hulpvraag: 'x',
      melding: { voor: 'ander', cliënt: { bsn: onbekend } },
    });

    expect(antwoord.status).toBe(422);
    expect(await antwoord.text()).not.toContain(onbekend);
    expect(await persoonMet(onbekend)).toBeUndefined();
    expect(await databases.voor(vlietdorp).selectFrom('melding').select('id').execute()).toHaveLength(voor.length);
  });

  it('een inwoner van Heuvelstad ziet de melding van Vlietdorp niet, en Vlietdorp krijgt geen auditregel', async () => {
    const voor = (await auditVan(meldingVanSam)).length;

    expect((await vraag(`/portaal/meldingen/${meldingVanSam}`, 'lotte')).status).toBe(404);
    const bijLotte = ((await (await vraag('/portaal/meldingen', 'lotte')).json()) as { id: string }[]).map((m) => m.id);
    expect(bijLotte).not.toContain(meldingVanSam);
    expect(await auditVan(meldingVanSam)).toHaveLength(voor);
  });

  it('een consulent mag niet in het portaal, een inwoner niet op de routes van de werkplek', async () => {
    expect(
      (await vraag('/portaal/meldingen', 'fatima', { hulpvraag: 'x', melding: { voor: 'zichzelf' } })).status,
    ).toBe(403);
    expect((await vraag(`/portaal/meldingen/${meldingVanSam}`, 'fatima')).status).toBe(403);
    expect((await vraag(`/meldingen/${meldingVanSam}`, 'sam')).status).toBe(403);
    expect((await vraag('/werkvoorraad', 'sam')).status).toBe(403);
    expect((await vraag('/portaal/meldingen', 'fatima')).status).toBe(403);
    expect((await vraag('/portaal/mijn-gegevens', 'fatima')).status).toBe(403);
  });

  it('geen BSN in een URL, een applicatielog of een auditregel (V10)', async () => {
    const audit = [...(await auditVan(meldingVanSam)), ...(await auditVan(meldingNamensSam))];
    const personen = await Promise.all([persoonMet(BSN_SAM), persoonMet(BSN_NOOR)]);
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

    for (const bsn of [BSN_SAM, BSN_NOOR]) {
      expect(urls.join('\n')).not.toContain(bsn);
      expect(log.join('\n')).not.toContain(bsn);
      expect(JSON.stringify([...audit, ...persoonsregels])).not.toContain(bsn);
    }
  });
});
