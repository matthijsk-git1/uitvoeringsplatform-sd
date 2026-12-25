import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Herverdelen en overdragen tegen de echte Keycloak en database (job omgeving; R-010, ADR-0027), met
// de negatieve tests uit security.md: zonder token, verkeerde rol, geen teamleider van het team, andere
// gemeente. Teams zet de beheerrol klaar; een achtervoegsel per run houdt de test herhaalbaar.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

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
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';
const token = (gebruiker: string) => gebruikers[gebruiker]?.token ?? '';

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'tara'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['heuvelstad', 'hanna'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const vd = alsBeheerder(vlietdorp);
  const hs = alsBeheerder(heuvelstad);
  try {
    await vd
      .insertInto('team')
      .values({ id: id('noord'), naam: 'Team Noord' })
      .execute();
    await vd
      .insertInto('teamlid')
      .values([
        { team: id('noord'), medewerker: sub('tara'), rol: 'teamleider' },
        { team: id('noord'), medewerker: sub('fatima'), rol: 'consulent' },
        { team: id('noord'), medewerker: sub('daan'), rol: 'consulent' },
      ])
      .execute();
    const melding = (naam: string, status: string) => ({
      id: id(naam),
      meldingsdatum: '2026-11-02',
      toegewezen_aan: sub('fatima'),
      team: id('noord'),
      status,
    });
    await vd
      .insertInto('melding')
      .values([
        melding('R-1', 'nieuw'),
        melding('R-2', 'in behandeling'),
        melding('R-3', 'afgerond'),
        melding('R-4', 'in behandeling'),
      ])
      .execute();
    // Hanna is teamleider in Heuvelstad, van een team met hetzelfde ID; dat geeft geen pad naar Vlietdorp.
    await hs
      .insertInto('team')
      .values({ id: id('noord'), naam: 'Team Noord (Heuvelstad)' })
      .execute();
    await hs
      .insertInto('teamlid')
      .values({ team: id('noord'), medewerker: sub('hanna'), rol: 'teamleider' })
      .execute();
  } finally {
    await vd.destroy();
    await hs.destroy();
  }

  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

const post = (pad: string, body: unknown, gebruiker?: string) =>
  fetch(`${basis}${pad}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(gebruiker ? { authorization: `Bearer ${token(gebruiker)}` } : {}),
    },
    body: JSON.stringify(body),
  });
const toegewezen = async (melding: string) =>
  (
    await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select('toegewezen_aan')
      .where('id', '=', id(melding))
      .executeTakeFirstOrThrow()
  ).toegewezen_aan;
const auditVan = (gemeente: GemeenteId, actor: string) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .select(['handeling', 'objecttype', 'object_id', 'doel'])
    .where('actor', '=', actor)
    .where('object_id', 'like', `%-${run}`)
    .orderBy('id')
    .execute();
// Alle regels van de actor, ook op een object zonder het achtervoegsel van deze run (een ID van de verkeerde
// vorm). De integratietests draaien na elkaar (fileParallelism: false), dus voor en na vergelijken mag.
const aantalAuditVan = async (gemeente: GemeenteId, actor: string) =>
  Number(
    (
      await databases
        .voor(gemeente)
        .selectFrom('audit')
        .select((eb) => eb.fn.countAll().as('aantal'))
        .where('actor', '=', actor)
        .executeTakeFirstOrThrow()
    ).aantal,
  );

describe('POST /meldingen/:id/herverdelen (R-010)', () => {
  const pad = () => `/meldingen/${id('R-4')}/herverdelen`;
  // Besluit 11: `van` is bij wie R-4 lag toen tara de lijst zag (fatima, tot de geslaagde herverdeling hieronder).
  const geldig = () => ({ van: sub('fatima'), naar: sub('daan'), reden: 'te hoge belasting' });

  it('zonder token: 401', async () => {
    expect((await post(pad(), geldig())).status).toBe(401);
  });

  it('een consulent (verkeerde rol): 404 met een auditregel, niets gewijzigd', async () => {
    expect((await post(pad(), geldig(), 'fatima')).status).toBe(404);
    expect(await toegewezen('R-4')).toBe(sub('fatima'));
    expect(await auditVan(vlietdorp, sub('fatima'))).toMatchObject([
      { handeling: 'herverdelen geweigerd', objecttype: 'melding', object_id: id('R-4'), doel: 'werk verdelen' },
    ]);
  });

  it('teamleider van een andere gemeente: 404, de regel in de eigen gemeente, niets in Vlietdorp', async () => {
    expect((await post(pad(), geldig(), 'hanna')).status).toBe(404);
    expect(await toegewezen('R-4')).toBe(sub('fatima'));
    expect((await auditVan(heuvelstad, sub('hanna'))).map((r) => r.handeling)).toEqual(['herverdelen geweigerd']);
    expect(await auditVan(vlietdorp, sub('hanna'))).toEqual([]);
  });

  it('zonder reden: 422 zonder gegevens van de melding, met een auditregel', async () => {
    const antwoord = await post(pad(), { van: sub('fatima'), naar: sub('daan') }, 'tara');

    expect(antwoord.status).toBe(422);
    const tekst = await antwoord.text();
    expect(tekst).not.toContain(id('R-4'));
    // ADR-0028, aanvulling 2026-12-04: de fout als vaste waarde naast de zin.
    expect(JSON.parse(tekst)).toMatchObject({ message: 'Ongeldige invoer: reden ontbreekt', reden: 'reden ontbreekt' });
    expect((await auditVan(vlietdorp, sub('tara'))).map((r) => r.handeling)).toEqual(['herverdelen geweigerd']);
  });

  it('een vormfout (onbekend veld, te lang veld, ID van de verkeerde vorm): 400 zonder auditregel (ADR-0020, aanvulling 2026-11-13)', async () => {
    const voor = await aantalAuditVan(vlietdorp, sub('tara'));

    expect((await post(pad(), { ...geldig(), team: 'x' }, 'tara')).status).toBe(400);
    expect((await post(pad(), { ...geldig(), reden: 'x'.repeat(65) }, 'tara')).status).toBe(400);
    // Besluit 11: zonder `van` is het verzoek niet volledig (ADR-0027, aanvulling 2026-12-06).
    expect((await post(pad(), { naar: sub('daan'), reden: 'te hoge belasting' }, 'tara')).status).toBe(400);
    expect((await post('/meldingen/R-4;drop/herverdelen', geldig(), 'tara')).status).toBe(400);

    expect(await toegewezen('R-4')).toBe(sub('fatima'));
    expect(await aantalAuditVan(vlietdorp, sub('tara'))).toBe(voor);
  });

  it('tara herverdeelt naar daan: toewijzing, geschiedenis, taak overdracht en auditregel herverdelen', async () => {
    const antwoord = await post(pad(), geldig(), 'tara');

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ melding: id('R-4'), consulent: sub('daan') });
    expect(await toegewezen('R-4')).toBe(sub('daan'));
    // De taak bewaart geen eigenaar en status meer (ADR-0029, migratie 0018) ...
    const taken = await databases
      .voor(vlietdorp)
      .selectFrom('taak')
      .selectAll()
      .where('melding', '=', id('R-4'))
      .execute();
    expect(taken.map((t) => [t.soort, 'eigenaar' in t, 'status' in t])).toEqual([['overdracht', false, false]]);
    // ... maar daan ziet hem als eigenaar, afgeleid uit de toewijzing.
    const detail = await fetch(`${basis}/meldingen/${id('R-4')}`, {
      headers: { authorization: `Bearer ${token('daan')}` },
    });
    expect(detail.status).toBe(200);
    const { taken: gezien } = (await detail.json()) as { taken: { soort: string; status: string; eigenaar: string }[] };
    expect(gezien).toEqual([expect.objectContaining({ soort: 'overdracht', status: 'open', eigenaar: sub('daan') })]);
    const geschiedenis = await databases
      .voor(vlietdorp)
      .selectFrom('toewijzing')
      .select(['soort', 'consulent', 'reden', 'actor'])
      .where('melding', '=', id('R-4'))
      .execute();
    expect(geschiedenis).toEqual([
      { soort: 'herverdelen', consulent: sub('daan'), reden: 'te hoge belasting', actor: sub('tara') },
    ]);
    expect((await auditVan(vlietdorp, sub('tara'))).map((r) => r.handeling)).toEqual([
      'herverdelen geweigerd',
      'herverdelen',
    ]);
  });

  it('naar de huidige consulent: 422 met een auditregel, de melding ongewijzigd (T4, W5)', async () => {
    // Na de vorige test ligt R-4 bij daan; tara ziet dat ook.
    const voor = await databases
      .voor(vlietdorp)
      .selectFrom('toewijzing')
      .select('soort')
      .where('melding', '=', id('R-4'))
      .execute();

    const antwoord = await post(pad(), { ...geldig(), van: sub('daan') }, 'tara');

    expect(antwoord.status).toBe(422);
    const tekst = await antwoord.text();
    expect(tekst).not.toContain(id('R-4'));
    expect(JSON.parse(tekst)).toMatchObject({ reden: 'nieuwe consulent is dezelfde als de huidige' });
    expect(await toegewezen('R-4')).toBe(sub('daan'));
    const na = await databases
      .voor(vlietdorp)
      .selectFrom('toewijzing')
      .select('soort')
      .where('melding', '=', id('R-4'))
      .execute();
    expect(na).toEqual(voor);
    const taken = await databases
      .voor(vlietdorp)
      .selectFrom('taak')
      .select('soort')
      .where('melding', '=', id('R-4'))
      .execute();
    expect(taken).toEqual([{ soort: 'overdracht' }]);
    expect((await auditVan(vlietdorp, sub('tara'))).map((r) => r.handeling)).toEqual([
      'herverdelen geweigerd',
      'herverdelen',
      'herverdelen geweigerd',
    ]);
  });

  it('besluit 11 (V-HV1): op een verouderde lijst (R-4 nog bij fatima gezien): 409 toewijzing veranderd, niets gewijzigd', async () => {
    // R-4 ligt bij daan; tara stuurt wat ze eerder zag: fatima.
    const antwoord = await post(pad(), { ...geldig(), naar: sub('daan') }, 'tara');

    expect(antwoord.status).toBe(409);
    const tekst = await antwoord.text();
    expect(tekst).not.toContain(id('R-4'));
    expect(tekst).not.toContain(sub('daan'));
    expect(JSON.parse(tekst)).toMatchObject({
      message: 'De melding is intussen aan een ander toegewezen',
      reden: 'toewijzing veranderd',
    });
    expect(await toegewezen('R-4')).toBe(sub('daan'));
    const taken = await databases
      .voor(vlietdorp)
      .selectFrom('taak')
      .select('soort')
      .where('melding', '=', id('R-4'))
      .execute();
    expect(taken).toEqual([{ soort: 'overdracht' }]);
    expect((await auditVan(vlietdorp, sub('tara'))).map((r) => r.handeling)).toEqual([
      'herverdelen geweigerd',
      'herverdelen',
      'herverdelen geweigerd',
      'herverdelen geweigerd',
    ]);
  });
});

describe('POST /teams/:team/overdragen (R-010)', () => {
  const pad = () => `/teams/${id('noord')}/overdragen`;
  const geldig = () => ({ van: sub('fatima'), naar: sub('daan'), reden: 'afwezig' });

  it('zonder token: 401; zonder rol teamleider: 403', async () => {
    expect((await post(pad(), geldig())).status).toBe(401);
    expect((await post(pad(), geldig(), 'fatima')).status).toBe(403);
  });

  it('zonder rol teamleider: 403 zonder auditregel, zoals de teamwerkvoorraad (T6, ADR-0027)', async () => {
    expect((await post(pad(), geldig(), 'fatima')).status).toBe(403);
    // Alleen de sleutels van deze run (LES-0011): fatima heeft hierboven al `herverdelen geweigerd` op R-4.
    const opHetTeam = (await auditVan(vlietdorp, sub('fatima'))).filter(
      (r) => r.object_id === id('noord') || r.handeling.startsWith('overdragen'),
    );
    expect(opHetTeam).toEqual([]);
    expect(await toegewezen('R-1')).toBe(sub('fatima'));
  });

  it('teamleider van een andere gemeente: 404', async () => {
    expect((await post(pad(), geldig(), 'hanna')).status).toBe(404);
    expect(await toegewezen('R-1')).toBe(sub('fatima'));
  });

  it('een onbekende reden: 422', async () => {
    const antwoord = await post(pad(), { ...geldig(), reden: 'vakantie' }, 'tara');
    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ reden: 'onbekende reden' });
    expect(await toegewezen('R-1')).toBe(sub('fatima'));
  });

  it('een vormfout (onbekend veld, team-ID van de verkeerde vorm): 400 zonder auditregel (ADR-0020, aanvulling 2026-11-13)', async () => {
    const voor = await aantalAuditVan(vlietdorp, sub('tara'));

    expect((await post(pad(), { ...geldig(), melding: 'x' }, 'tara')).status).toBe(400);
    expect((await post('/teams/noord;drop/overdragen', geldig(), 'tara')).status).toBe(400);

    expect(await toegewezen('R-1')).toBe(sub('fatima'));
    expect(await aantalAuditVan(vlietdorp, sub('tara'))).toBe(voor);
  });

  it('van gelijk aan naar: 422 met een auditregel op het team, de meldingen van fatima ongewijzigd (T4, W5)', async () => {
    const geweigerd = async () =>
      (await auditVan(vlietdorp, sub('tara'))).filter(
        (r) => r.handeling === 'overdragen geweigerd' && r.object_id === id('noord'),
      ).length;
    const voor = await geweigerd();

    const antwoord = await post(pad(), { ...geldig(), naar: sub('fatima') }, 'tara');

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ reden: 'nieuwe consulent is dezelfde als de vorige' });
    expect([await toegewezen('R-1'), await toegewezen('R-2'), await toegewezen('R-3')]).toEqual([
      sub('fatima'),
      sub('fatima'),
      sub('fatima'),
    ]);
    const geschiedenis = await databases
      .voor(vlietdorp)
      .selectFrom('toewijzing')
      .select('melding')
      .where('melding', 'in', [id('R-1'), id('R-2'), id('R-3')])
      .execute();
    expect(geschiedenis).toEqual([]);
    const taken = await databases
      .voor(vlietdorp)
      .selectFrom('taak')
      .select('melding')
      .where('melding', 'in', [id('R-1'), id('R-2'), id('R-3')])
      .execute();
    expect(taken).toEqual([]);
    expect(await geweigerd()).toBe(voor + 1);
    expect((await auditVan(vlietdorp, sub('tara'))).filter((r) => r.handeling === 'overdragen')).toEqual([]);
  });

  it('tara draagt het werk van fatima over aan daan: wat niet afgerond is, met per melding een taak', async () => {
    const antwoord = await post(pad(), geldig(), 'tara');

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({
      team: id('noord'),
      consulent: sub('daan'),
      meldingen: [
        { id: id('R-1'), zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/) },
        { id: id('R-2'), zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/) },
      ],
    });
    expect([await toegewezen('R-1'), await toegewezen('R-2'), await toegewezen('R-3')]).toEqual([
      sub('daan'),
      sub('daan'),
      sub('fatima'),
    ]);
    const overdragen = (await auditVan(vlietdorp, sub('tara'))).filter((r) => r.handeling === 'overdragen');
    expect(overdragen.map((r) => r.object_id)).toEqual([id('R-1'), id('R-2')]);
  });
});
