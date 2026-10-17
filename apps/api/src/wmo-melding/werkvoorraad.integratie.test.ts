import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { STANDAARDTEAM } from '../database/migraties/0004-team.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';

// Tegen de echte database en Keycloak (job omgeving). Synthetische meldingen zoals in de
// specificatie; een achtervoegsel per run houdt de test herhaalbaar op dezelfde database.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['vlietdorp', 'tara'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const opslag = new MeldingOpslag(databases);
  const fatima = gebruikers['fatima']?.id ?? '';
  const daan = gebruikers['daan']?.id ?? '';
  const iris = gebruikers['iris']?.id ?? '';
  await opslag.opslaan(vlietdorp, {
    id: id('M-1'),
    meldingsdatum: '2026-11-02',
    toegewezenAan: fatima,
    team: STANDAARDTEAM,
  });
  await opslag.opslaan(vlietdorp, {
    id: id('M-2'),
    meldingsdatum: '2026-11-02',
    toegewezenAan: daan,
    team: STANDAARDTEAM,
  });
  await opslag.opslaan(vlietdorp, {
    id: id('M-3'),
    meldingsdatum: '2026-10-12',
    toegewezenAan: fatima,
    team: STANDAARDTEAM,
  });
  await opslag.opslaan(vlietdorp, {
    id: id('M-4'),
    meldingsdatum: '2026-11-02',
    toegewezenAan: fatima,
    team: STANDAARDTEAM,
  });
  await opslag.opslaan(vlietdorp, {
    id: id('M-5'),
    meldingsdatum: '2026-10-05',
    toegewezenAan: fatima,
    status: 'afgerond',
    team: STANDAARDTEAM,
  });
  // M-6 is aan tara toegewezen, maar tara heeft de rol consulent niet: zo is de rolcontrole los van
  // de toewijzing te testen (ADR-0020).
  await opslag.opslaan(vlietdorp, {
    id: id('M-6'),
    meldingsdatum: '2026-11-02',
    toegewezenAan: gebruikers['tara']?.id ?? '',
    team: STANDAARDTEAM,
  });
  await opslag.opslaan(heuvelstad, {
    id: id('H-1'),
    meldingsdatum: '2026-11-04',
    toegewezenAan: iris,
    team: STANDAARDTEAM,
  });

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

const vraag = async (pad: string, gebruiker?: string, method = 'GET') =>
  fetch(`${basis}${pad}`, {
    method,
    ...(gebruiker ? { headers: { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } } : {}),
  });
const pakOp = async (melding: string, gebruiker?: string) => vraag(`/meldingen/${melding}/oppakken`, gebruiker, 'POST');

interface Regel {
  id: string;
  status: string;
  einddatum: string | null;
  termijnstatus: string | null;
  uitleg: string;
}
const vanDezeRun = (meldingen: Regel[]) => meldingen.filter((m) => m.id.endsWith(`-${run}`));

const auditVan = (gemeente: GemeenteId, actor: string) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .selectAll()
    .where('actor', '=', actor)
    .where('object_id', 'like', `%-${run}`)
    .execute();

describe('GET /werkvoorraad', () => {
  it('fatima ziet M-3 en M-1, op volgorde van de onderzoekstermijn, en niet M-2', async () => {
    const antwoord = await vraag('/werkvoorraad?peildatum=2026-11-16', 'fatima');

    expect(antwoord.status).toBe(200);
    const lichaam = (await antwoord.json()) as { peildatum: string; meldingen: Regel[] };
    expect(lichaam.peildatum).toBe('2026-11-16');
    expect(vanDezeRun(lichaam.meldingen).map((m) => m.id)).toEqual([id('M-3'), id('M-1'), id('M-4')]);
  });

  it('een afgeronde melding (M-5) staat niet in de werkvoorraad', async () => {
    const lichaam = (await (await vraag('/werkvoorraad?peildatum=2026-11-16', 'fatima')).json()) as {
      meldingen: Regel[];
    };

    expect(lichaam.meldingen.map((m) => m.id)).not.toContain(id('M-5'));
  });

  it('M-3 heeft de termijnstatus let op, met als reden de onderzoekstermijn van zes weken', async () => {
    const lichaam = (await (await vraag('/werkvoorraad?peildatum=2026-11-16', 'fatima')).json()) as {
      meldingen: Regel[];
    };
    const m3 = lichaam.meldingen.find((m) => m.id === id('M-3'));

    expect(m3).toMatchObject({ einddatum: '2026-11-23', termijnstatus: 'let op' });
    expect(m3?.uitleg).toContain('zes weken na de melding');
  });

  it('daan ziet M-2', async () => {
    const lichaam = (await (await vraag('/werkvoorraad?peildatum=2026-11-16', 'daan')).json()) as {
      meldingen: Regel[];
    };

    expect(vanDezeRun(lichaam.meldingen).map((m) => m.id)).toEqual([id('M-2')]);
  });

  it('elke getoonde melding staat in de audit van Vlietdorp, met doel werkvoorraad bekijken', async () => {
    const fatima = gebruikers['fatima']?.id ?? '';
    const regels = await auditVan(vlietdorp, fatima);

    expect(
      regels.filter((r) => r.doel === 'werkvoorraad bekijken' && r.handeling === 'raadplegen').map((r) => r.object_id),
    ).toEqual(expect.arrayContaining([id('M-1'), id('M-3')]));
  });

  it('zonder token: 401', async () => {
    expect((await vraag('/werkvoorraad')).status).toBe(401);
  });

  it('verkeerde rol (tara is teamleider): 403', async () => {
    expect((await vraag('/werkvoorraad', 'tara')).status).toBe(403);
  });

  it('een ongeldige peildatum: 400', async () => {
    expect((await vraag('/werkvoorraad?peildatum=2026-02-30', 'fatima')).status).toBe(400);
  });
});

describe('GET /meldingen/:id', () => {
  it('fatima ziet haar eigen melding M-1', async () => {
    const antwoord = await vraag(`/meldingen/${id('M-1')}?peildatum=2026-11-16`, 'fatima');

    expect(antwoord.status).toBe(200);
    expect((await antwoord.json()) as Regel).toMatchObject({
      id: id('M-1'),
      einddatum: '2026-12-14',
      termijnstatus: 'ruim',
    });
  });

  it('zonder toewijzing (fatima vraagt M-2 van daan op): 404, en een geweigerde poging in de audit', async () => {
    expect((await vraag(`/meldingen/${id('M-2')}`, 'fatima')).status).toBe(404);

    const regels = await auditVan(vlietdorp, gebruikers['fatima']?.id ?? '');
    expect(regels.some((r) => r.object_id === id('M-2') && r.handeling === 'raadplegen geweigerd')).toBe(true);
  });

  it('andere gemeente (iris vraagt M-1 op): 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const iris = gebruikers['iris']?.id ?? '';

    expect((await vraag(`/meldingen/${id('M-1')}`, 'iris')).status).toBe(404);

    const inHeuvelstad = await auditVan(heuvelstad, iris);
    expect(inHeuvelstad.map((r) => [r.object_id, r.handeling, r.gemeente])).toContainEqual([
      id('M-1'),
      'raadplegen geweigerd',
      'heuvelstad',
    ]);
    expect(await auditVan(vlietdorp, iris)).toEqual([]);
  });

  it('zonder token: 401', async () => {
    expect((await vraag(`/meldingen/${id('M-1')}`)).status).toBe(401);
  });

  it('verkeerde rol (tara is teamleider): 404, en een geweigerde poging in de audit (ADR-0020)', async () => {
    expect((await vraag(`/meldingen/${id('M-1')}`, 'tara')).status).toBe(404);

    const regels = await auditVan(vlietdorp, gebruikers['tara']?.id ?? '');
    expect(regels.some((r) => r.object_id === id('M-1') && r.handeling === 'raadplegen geweigerd')).toBe(true);
  });

  it('verkeerde rol, ook als de melding aan je is toegewezen (tara, M-6): 404 met een geweigerde poging', async () => {
    expect((await vraag(`/meldingen/${id('M-6')}`, 'tara')).status).toBe(404);

    const regels = await auditVan(vlietdorp, gebruikers['tara']?.id ?? '');
    expect(regels.some((r) => r.object_id === id('M-6') && r.handeling === 'raadplegen geweigerd')).toBe(true);
  });

  it('een ongeldig ID: 400', async () => {
    expect((await vraag('/meldingen/M-1;drop', 'fatima')).status).toBe(400);
  });
});

describe('POST /meldingen/:id/oppakken', () => {
  it('fatima pakt M-4 op: in behandeling, ook bij opnieuw inzien', async () => {
    const antwoord = await pakOp(id('M-4'), 'fatima');

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ id: id('M-4'), status: 'in behandeling' });
    expect(((await (await vraag(`/meldingen/${id('M-4')}`, 'fatima')).json()) as Regel).status).toBe('in behandeling');
  });

  it('de audit van Vlietdorp heeft precies één regel oppakken, met doel en tijdstip, ook na opnieuw oppakken', async () => {
    expect((await pakOp(id('M-4'), 'fatima')).status).toBe(200);

    const regels = (await auditVan(vlietdorp, gebruikers['fatima']?.id ?? '')).filter(
      (r) => r.object_id === id('M-4') && r.handeling === 'oppakken',
    );
    expect(regels).toHaveLength(1);
    expect(regels[0]).toMatchObject({ doel: 'melding behandelen', gemeente: 'vlietdorp', objecttype: 'melding' });
    expect(regels[0]?.tijdstip).toBeInstanceOf(Date);
  });

  it('een afgeronde melding: 409, status blijft afgerond', async () => {
    expect((await pakOp(id('M-5'), 'fatima')).status).toBe(409);

    const rij = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select('status')
      .where('id', '=', id('M-5'))
      .executeTakeFirst();
    expect(rij?.status).toBe('afgerond');
  });

  it('zonder toewijzing (fatima pakt M-2 van daan op): 404, status blijft nieuw, geweigerd in de audit', async () => {
    expect((await pakOp(id('M-2'), 'fatima')).status).toBe(404);

    const rij = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select('status')
      .where('id', '=', id('M-2'))
      .executeTakeFirst();
    expect(rij?.status).toBe('nieuw');
    const regels = await auditVan(vlietdorp, gebruikers['fatima']?.id ?? '');
    expect(regels.some((r) => r.object_id === id('M-2') && r.handeling === 'oppakken geweigerd')).toBe(true);
  });

  it('andere gemeente (iris pakt M-1 op): 404, geweigerd in Heuvelstad, niets in Vlietdorp', async () => {
    const iris = gebruikers['iris']?.id ?? '';

    expect((await pakOp(id('M-1'), 'iris')).status).toBe(404);

    const inHeuvelstad = await auditVan(heuvelstad, iris);
    expect(inHeuvelstad.map((r) => [r.object_id, r.handeling])).toContainEqual([id('M-1'), 'oppakken geweigerd']);
    expect(await auditVan(vlietdorp, iris)).toEqual([]);
  });

  it('zonder token: 401', async () => {
    expect((await pakOp(id('M-1'))).status).toBe(401);
  });

  it('verkeerde rol, ook als de melding aan je is toegewezen (tara, M-6): 404, status blijft nieuw, geweigerd in de audit (ADR-0020)', async () => {
    expect((await pakOp(id('M-6'), 'tara')).status).toBe(404);

    const rij = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select('status')
      .where('id', '=', id('M-6'))
      .executeTakeFirst();
    expect(rij?.status).toBe('nieuw');
    const regels = await auditVan(vlietdorp, gebruikers['tara']?.id ?? '');
    expect(regels.some((r) => r.object_id === id('M-6') && r.handeling === 'oppakken geweigerd')).toBe(true);
  });

  it('een ongeldig ID: 400', async () => {
    expect((await pakOp('M-1;drop', 'fatima')).status).toBe(400);
  });
});
