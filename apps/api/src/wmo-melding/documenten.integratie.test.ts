import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Documenten tegen de echte Keycloak, database en objectopslag (job omgeving; R-018, ADR-0030). Het hele
// pad: fatima voegt een document toe, de inhoud staat in de objectopslag en de gegevens in de database,
// de lijst en het ophalen schrijven elk hun auditregel, vrijgeven één keer; met de negatieve tests uit
// security.md en de grens op de grote body. Elke run maakt een eigen melding.

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let melding = '';
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';
const pdf = Buffer.from(`%PDF-1.7 synthetische offerte voor een traplift ${Date.now()}`);

async function vraag(methode: string, pad: string, gebruiker?: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      ...(gebruiker ? { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
}

const document = (inhoud: Buffer = pdf, soort = 'offerte') => ({
  soort,
  herkomst: 'externe partij',
  onderwerp: 'traplift',
  inhoud: inhoud.toString('base64'),
});
const documenten = () => `/meldingen/${melding}/documenten`;

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'marieke'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['heuvelstad', 'iris'],
    ['heuvelstad', 'anita'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();

  const gemeld = await vraag('POST', '/portaal/meldingen', 'kees', {
    hulpvraag: 'Synthetische hulpvraag voor documenten',
    melding: { voor: 'zichzelf' },
  });
  expect(gemeld.status).toBe(201);
  melding = ((await gemeld.json()) as { id: string }).id;
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  const vd = maakPostgresDatabase(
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
    await vd
      .updateTable('melding')
      .set({ toegewezen_aan: sub('fatima') })
      .where('id', '=', melding)
      .execute();
  } finally {
    await vd.destroy();
  }
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

let id = '';

describe('documenten voor de consulent (R-018, GC-067)', () => {
  it('zonder token 401; een inwoner 403; zonder toewijzing 404; een andere gemeente 404', async () => {
    expect((await vraag('POST', documenten(), undefined, document())).status).toBe(401);
    expect((await vraag('POST', documenten(), 'kees', document())).status).toBe(403);
    expect((await vraag('POST', documenten(), 'daan', document())).status).toBe(404);
    expect((await vraag('POST', documenten(), 'iris', document())).status).toBe(404);
    expect((await vraag('GET', documenten(), 'daan')).status).toBe(404);
  });

  it('toevoegen: 201, niet zichtbaar voor de inwoner; de inhoud staat in de objectopslag, niet in de database', async () => {
    const antwoord = await vraag('POST', documenten(), 'fatima', document());
    expect(antwoord.status).toBe(201);
    const toegevoegd = (await antwoord.json()) as { id: string; zichtbaarVoorDeInwoner: string; mediatype: string };
    expect(toegevoegd).toMatchObject({ zichtbaarVoorDeInwoner: 'nee', mediatype: 'application/pdf' });
    id = toegevoegd.id;

    const rij = await databases
      .voor(vlietdorp)
      .selectFrom('document')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(rij).toMatchObject({ melding, soort: 'offerte', herkomst: 'externe partij', grootte: pdf.byteLength });
    expect(JSON.stringify(rij)).not.toContain('PDF');
    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('object_id', '=', id)
      .execute();
    expect(audit).toEqual([{ handeling: 'toevoegen', objecttype: 'document', doel: 'onderzoek' }]);
  });

  it('de lijst en ophalen: elk een auditregel; de inhoud als bijlage, gelijk aan wat er werd opgestuurd', async () => {
    const lijst = (await (await vraag('GET', documenten(), 'fatima')).json()) as {
      zaaknummer: string;
      documenten: { id: string }[];
    };
    expect(lijst.zaaknummer).toMatch(/^\d{4}-\d{6}$/);
    expect(lijst.documenten.map((d) => d.id)).toEqual([id]);

    const antwoord = await vraag('GET', `${documenten()}/${id}`, 'fatima');
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('content-type')).toBe('application/pdf');
    expect(antwoord.headers.get('content-disposition')).toBe(`attachment; filename="document-${id}.pdf"`);
    expect(antwoord.headers.get('x-content-type-options')).toBe('nosniff');
    expect(antwoord.headers.get('content-security-policy')).toContain('sandbox');
    expect(Buffer.from(await antwoord.arrayBuffer())).toEqual(pdf);

    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select('handeling')
      .where('object_id', '=', id)
      .orderBy('id')
      .execute();
    expect(audit.map((a) => a.handeling)).toEqual(['toevoegen', 'raadplegen', 'raadplegen']);
  });

  it('vrijgeven: 200 en zichtbaar; een tweede keer 409; zonder toewijzing 404', async () => {
    const vrij = await vraag('POST', `${documenten()}/${id}/vrijgeven`, 'fatima');
    expect(vrij.status).toBe(200);
    expect(await vrij.json()).toMatchObject({ zichtbaarVoorDeInwoner: 'ja' });
    expect((await vraag('POST', `${documenten()}/${id}/vrijgeven`, 'fatima')).status).toBe(409);
    expect((await vraag('POST', `${documenten()}/${id}/vrijgeven`, 'daan')).status).toBe(404);
  });

  it('invoerfouten: een ander type 422, ongeldige base64 400, net boven 5 MB 422', async () => {
    const html = await vraag('POST', documenten(), 'fatima', document(Buffer.from('<html>')));
    expect(html.status).toBe(422);
    // ADR-0028, aanvulling 2026-12-04: de fout als vaste waarde naast de zin.
    expect(await html.json()).toMatchObject({ reden: 'alleen PDF, JPEG of PNG' });
    expect((await vraag('POST', documenten(), 'fatima', { ...document(), inhoud: 'geen base64!' })).status).toBe(400);
    // Net boven 5 MB, maar als base64 onder de 7 MB van de body: het domein weigert het.
    const netTeGroot = Buffer.alloc(5 * 1024 * 1024 + 1024);
    pdf.copy(netTeGroot);
    const teGroot = await vraag('POST', documenten(), 'fatima', document(netTeGroot));
    expect(teGroot.status).toBe(422);
    expect(await teGroot.json()).toMatchObject({ reden: 'het document is groter dan 5 MB' });
  });

  it('de grote body alleen op deze route: 200 kB naar een andere route 413; meer dan 7 MB ook hier 413', async () => {
    // Het verslag mag tot 1 MB (VS4); verstrekken heeft alleen `bijgewerkt` als body en houdt 100 kB.
    const tweehonderdKb = JSON.stringify({ x: 'x'.repeat(200 * 1024) });
    const verstrekken = `/meldingen/${melding}/verslag/verstrekken`;
    expect((await vraag('POST', verstrekken, 'fatima', tweehonderdKb)).status).toBe(413);
    // 6 MB is als base64 al meer dan 7 MB: de body is te groot, nog vóór het domein.
    const zesMb = Buffer.alloc(6 * 1024 * 1024);
    pdf.copy(zesMb);
    expect((await vraag('POST', documenten(), 'fatima', document(zesMb))).status).toBe(413);
  });
});

describe('documenten in het portaal (R-018, GC-068)', () => {
  const portaal = () => `/portaal/meldingen/${melding}/documenten`;

  it('Kees ziet alleen het vrijgegeven document en haalt het op, als bijlage; elk met een auditregel', async () => {
    const nietVrij = (await (await vraag('POST', documenten(), 'fatima', document(pdf, 'medisch advies'))).json()) as {
      id: string;
    };

    const lijst = (await (await vraag('GET', portaal(), 'kees')).json()) as { id: string; soort: string }[];
    expect(lijst.map((d) => [d.id, d.soort])).toEqual([[id, 'offerte']]);
    expect(JSON.stringify(lijst)).not.toContain('externe partij');

    const antwoord = await vraag('GET', `${portaal()}/${id}`, 'kees');
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('content-disposition')).toBe(`attachment; filename="document-${id}.pdf"`);
    expect(Buffer.from(await antwoord.arrayBuffer())).toEqual(pdf);

    // GC-068: het niet vrijgegeven medisch advies: 404, met een auditregel op het document.
    const geweigerd = await vraag('GET', `${portaal()}/${nietVrij.id}`, 'kees');
    expect(geweigerd.status).toBe(404);
    expect(await geweigerd.text()).not.toContain('medisch');
    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('object_id', '=', nietVrij.id)
      .orderBy('id')
      .execute();
    expect(audit).toEqual([
      { handeling: 'toevoegen', objecttype: 'document', doel: 'onderzoek' },
      { handeling: 'raadplegen geweigerd', objecttype: 'document', doel: 'eigen zaak volgen' },
    ]);
  });

  it('Marieke is niet de cliënt: 404, ook voor het vrijgegeven document; een consulent 403; zonder token 401', async () => {
    expect((await vraag('GET', portaal(), 'marieke')).status).toBe(404);
    expect((await vraag('GET', `${portaal()}/${id}`, 'marieke')).status).toBe(404);
    expect((await vraag('GET', portaal(), 'fatima')).status).toBe(403);
    expect((await vraag('GET', portaal())).status).toBe(401);
  });
});

describe('het persoonlijk plan in het portaal (R-020, GC-037)', () => {
  const planPad = () => `/portaal/meldingen/${melding}/persoonlijk-plan`;

  it('Kees dient een plan in: 201; het staat bij de melding, en de consulent ziet het in de lijst', async () => {
    const antwoord = await vraag('POST', planPad(), 'kees', { inhoud: pdf.toString('base64') });
    expect(antwoord.status).toBe(201);
    const ontvangen = (await antwoord.json()) as { document: string };

    const zaak = (await (await vraag('GET', `/portaal/meldingen/${melding}`, 'kees')).json()) as {
      persoonlijkPlan: { totEnMet: string; ontvangen: string[] };
    };
    expect(zaak.persoonlijkPlan.ontvangen).toHaveLength(1);
    const lijst = (await (await vraag('GET', documenten(), 'fatima')).json()) as {
      documenten: { id: string; soort: string; herkomst: string; zichtbaarVoorDeInwoner: string }[];
    };
    expect(lijst.documenten.find((d) => d.id === ontvangen.document)).toMatchObject({
      soort: 'persoonlijk plan',
      herkomst: 'inwoner',
      zichtbaarVoorDeInwoner: 'nee',
    });
    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'actortype', 'doel'])
      .where('object_id', '=', ontvangen.document)
      .orderBy('id')
      .limit(1)
      .execute();
    expect(audit).toEqual([{ handeling: 'toevoegen', actortype: 'persoon', doel: 'persoonlijk plan indienen' }]);
  });

  it('Marieke is niet de cliënt 404; een consulent 403; geen PDF, JPEG of PNG 422; zonder token 401', async () => {
    expect((await vraag('POST', planPad(), 'marieke', { inhoud: pdf.toString('base64') })).status).toBe(404);
    expect((await vraag('POST', planPad(), 'fatima', { inhoud: pdf.toString('base64') })).status).toBe(403);
    expect((await vraag('POST', planPad(), 'kees', { inhoud: Buffer.from('<html>').toString('base64') })).status).toBe(
      422,
    );
    expect((await vraag('POST', planPad(), undefined, { inhoud: pdf.toString('base64') })).status).toBe(401);
  });
});

describe('een andere gemeente (iris en anita, Heuvelstad)', () => {
  const portaal = () => `/portaal/meldingen/${melding}/documenten`;
  /** De auditregels in een gemeente op de melding en de documenten van deze run. */
  async function auditOp(gemeente: GemeenteId) {
    const docs = await databases
      .voor(vlietdorp)
      .selectFrom('document')
      .select('id')
      .where('melding', '=', melding)
      .execute();
    return databases
      .voor(gemeente)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype', 'object_id', 'gemeente'])
      .where('object_id', 'in', [melding, ...docs.map((d) => d.id)])
      .orderBy('id')
      .execute();
  }
  const documentenBij = (gemeente: GemeenteId) =>
    databases
      .voor(gemeente)
      .selectFrom('document')
      .select(['id', 'soort', 'herkomst'])
      .where('melding', '=', melding)
      .orderBy('id')
      .execute();
  const geweigerdIn = async (gemeente: GemeenteId) =>
    (await auditOp(gemeente)).map((r) => [r.actor, r.handeling, r.objecttype, r.object_id, r.gemeente]);

  it('werkplek, de lijst en ophalen: zonder token 401; een inwoner 403; zonder toewijzing 404 bij ophalen', async () => {
    expect((await vraag('GET', documenten())).status).toBe(401);
    expect((await vraag('GET', documenten(), 'kees')).status).toBe(403);
    expect((await vraag('GET', `${documenten()}/${id}`)).status).toBe(401);
    expect((await vraag('GET', `${documenten()}/${id}`, 'kees')).status).toBe(403);
    expect((await vraag('GET', `${documenten()}/${id}`, 'daan')).status).toBe(404);
  });

  it('werkplek, vrijgeven: zonder token 401; een inwoner 403', async () => {
    expect((await vraag('POST', `${documenten()}/${id}/vrijgeven`)).status).toBe(401);
    expect((await vraag('POST', `${documenten()}/${id}/vrijgeven`, 'kees')).status).toBe(403);
  });

  it('iris vraagt de lijst en het document op: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const inVlietdorp = await auditOp(vlietdorp);

    const lijst = await vraag('GET', documenten(), 'iris');
    const ophalen = await vraag('GET', `${documenten()}/${id}`, 'iris');

    expect([lijst.status, ophalen.status]).toEqual([404, 404]);
    expect(Buffer.from(await ophalen.arrayBuffer()).includes(pdf)).toBe(false);
    const inHeuvelstad = await geweigerdIn(heuvelstad);
    expect(inHeuvelstad.filter((r) => r[0] === sub('iris') && r[1] === 'raadplegen geweigerd')).toEqual([
      [sub('iris'), 'raadplegen geweigerd', 'melding', melding, 'heuvelstad'],
      [sub('iris'), 'raadplegen geweigerd', 'melding', melding, 'heuvelstad'],
    ]);
    expect(await auditOp(vlietdorp)).toEqual(inVlietdorp);
  });

  it('iris geeft een document vrij: 404, geweigerd in Heuvelstad; in Vlietdorp niets, het blijft niet zichtbaar', async () => {
    const nieuw = (await (await vraag('POST', documenten(), 'fatima', document(pdf, 'medisch advies'))).json()) as {
      id: string;
    };
    const inVlietdorp = await auditOp(vlietdorp);

    expect((await vraag('POST', `${documenten()}/${nieuw.id}/vrijgeven`, 'iris')).status).toBe(404);

    expect(await geweigerdIn(heuvelstad)).toContainEqual([
      sub('iris'),
      'vrijgeven geweigerd',
      'melding',
      melding,
      'heuvelstad',
    ]);
    expect(await auditOp(vlietdorp)).toEqual(inVlietdorp);
    expect(
      await databases
        .voor(vlietdorp)
        .selectFrom('documentvrijgave')
        .selectAll()
        .where('document', '=', nieuw.id)
        .execute(),
    ).toEqual([]);
    const bijKees = (await (await vraag('GET', portaal(), 'kees')).json()) as { id: string }[];
    expect(bijKees.map((d) => d.id)).not.toContain(nieuw.id);
  });

  it('anita vraagt de documenten van Kees op, ook het vrijgegeven document: 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const inVlietdorp = await auditOp(vlietdorp);

    const lijst = await vraag('GET', portaal(), 'anita');
    const ophalen = await vraag('GET', `${portaal()}/${id}`, 'anita');

    expect([lijst.status, ophalen.status]).toEqual([404, 404]);
    expect(Buffer.from(await ophalen.arrayBuffer()).includes(pdf)).toBe(false);
    const inHeuvelstad = (await auditOp(heuvelstad)).map((r) => [r.handeling, r.objecttype, r.object_id, r.gemeente]);
    expect(inHeuvelstad).toContainEqual(['raadplegen geweigerd', 'melding', melding, 'heuvelstad']);
    expect(await auditOp(vlietdorp)).toEqual(inVlietdorp);
  });

  it('anita dient een persoonlijk plan in bij de melding van Kees: 404, geweigerd in Heuvelstad, geen document in Vlietdorp', async () => {
    const inVlietdorp = await auditOp(vlietdorp);
    const voor = await documentenBij(vlietdorp);

    const antwoord = await vraag('POST', `/portaal/meldingen/${melding}/persoonlijk-plan`, 'anita', {
      inhoud: pdf.toString('base64'),
    });

    expect(antwoord.status).toBe(404);
    const inHeuvelstad = (await auditOp(heuvelstad)).map((r) => [r.handeling, r.objecttype, r.object_id, r.gemeente]);
    expect(inHeuvelstad).toContainEqual(['toevoegen geweigerd', 'melding', melding, 'heuvelstad']);
    expect(await auditOp(vlietdorp)).toEqual(inVlietdorp);
    expect(await documentenBij(vlietdorp)).toEqual(voor);
    expect(await documentenBij(heuvelstad)).toEqual([]);
  });
});

describe('dezelfde inzending nog een keer (ADR-0046)', () => {
  it('dezelfde inzending drie keer tegelijk en daarna nog eens: één document (GC-208, ADR-0046)', async () => {
    const body = { ...document(), inzending: randomUUID() };
    const antwoorden = await Promise.all(Array.from({ length: 3 }, () => vraag('POST', documenten(), 'fatima', body)));
    antwoorden.push(await vraag('POST', documenten(), 'fatima', body));

    expect(antwoorden.map((a) => a.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(await Promise.all(antwoorden.map((a) => a.text()))).size).toBe(1);
    const rijen = databases.voor(vlietdorp).selectFrom('document').select('id').where('inzending', '=', body.inzending);
    expect(await rijen.execute()).toHaveLength(1);
    const anders = await vraag('POST', documenten(), 'fatima', { ...body, onderwerp: 'iets anders' });
    expect(anders.status).toBe(409);
    expect(await anders.json()).toMatchObject({ reden: 'al ontvangen' });
  });

  it('hetzelfde persoonlijk plan drie keer tegelijk en daarna nog eens: één plan (GC-217, ADR-0046)', async () => {
    const pad = `/portaal/meldingen/${melding}/persoonlijk-plan`;
    const body = { inhoud: pdf.toString('base64'), inzending: randomUUID() };
    const antwoorden = await Promise.all(Array.from({ length: 3 }, () => vraag('POST', pad, 'kees', body)));
    antwoorden.push(await vraag('POST', pad, 'kees', body));

    expect(antwoorden.map((a) => a.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(await Promise.all(antwoorden.map((a) => a.text()))).size).toBe(1);
    const rijen = databases.voor(vlietdorp).selectFrom('document').select('id').where('inzending', '=', body.inzending);
    expect(await rijen.execute()).toHaveLength(1);
    const ander = Buffer.from('%PDF-1.7 een ander plan').toString('base64');
    const anders = await vraag('POST', pad, 'kees', { ...body, inhoud: ander });
    expect(anders.status).toBe(409);
    expect(await anders.json()).toMatchObject({ reden: 'al ontvangen' });
  });
});
