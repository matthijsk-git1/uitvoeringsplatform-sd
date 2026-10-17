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
import { TEAMWERKVOORRAAD_VELDEN } from './application/teamwerkvoorraad-bekijken.js';

// Tegen de echte database en Keycloak (job omgeving). Teams en lidmaatschappen zet de beheerrol
// klaar, want de app-rol mag ze alleen lezen (ADR-0020). Een achtervoegsel per run houdt de test
// herhaalbaar op dezelfde database; de controles kijken alleen naar gegevens van deze run.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

/** Past de payload aan zonder opnieuw te ondertekenen. */
function vervals(token: string, aanpassen: (payload: Record<string, unknown>) => void): string {
  const [kop, inhoud, handtekening] = token.split('.');
  const payload = JSON.parse(Buffer.from(inhoud ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
  aanpassen(payload);
  return [kop, Buffer.from(JSON.stringify(payload)).toString('base64url'), handtekening].join('.');
}

function alsBeheerder(gemeente: GemeenteId): Kysely<Schema> {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase({
    host: configuratie.host,
    poort: configuratie.poort,
    database: verbinding.database,
    gebruiker: beheer.gebruiker,
    wachtwoord: beheer.wachtwoord,
  });
}

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['vlietdorp', 'tara'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);

  const vd = alsBeheerder(vlietdorp);
  const hs = alsBeheerder(heuvelstad);
  try {
    await vd
      .insertInto('team')
      .values([
        { id: id('noord'), naam: 'Team Noord' },
        { id: id('zuid'), naam: 'Team Zuid' },
      ])
      .execute();
    await vd
      .insertInto('teamlid')
      .values([
        { team: id('noord'), medewerker: sub('tara'), rol: 'teamleider' },
        { team: id('noord'), medewerker: sub('fatima'), rol: 'consulent' },
        { team: id('noord'), medewerker: sub('daan'), rol: 'consulent' },
        // Tara is in Team Zuid alleen lid: dat maakt haar geen teamleider van Zuid (T5).
        { team: id('zuid'), medewerker: sub('tara'), rol: 'consulent' },
      ])
      .execute();
    await vd
      .insertInto('melding')
      .values([
        { id: id('T-1'), meldingsdatum: '2026-11-02', toegewezen_aan: sub('fatima'), team: id('noord') },
        { id: id('T-2'), meldingsdatum: '2026-10-12', toegewezen_aan: null, team: id('noord') },
        { id: id('T-3'), meldingsdatum: '2026-10-12', toegewezen_aan: null, team: id('zuid') },
        {
          id: id('T-4'),
          meldingsdatum: '2026-10-05',
          toegewezen_aan: sub('daan'),
          team: id('noord'),
          status: 'afgerond',
        },
      ])
      .execute();

    // Heuvelstad: een team met hetzelfde ID, met Tara's interne ID als teamleider en een melding.
    // Tara mag die nooit zien: er is geen pad van haar token naar de database van Heuvelstad.
    await hs
      .insertInto('team')
      .values({ id: id('noord'), naam: 'Team Noord (Heuvelstad)' })
      .execute();
    await hs
      .insertInto('teamlid')
      .values({ team: id('noord'), medewerker: sub('tara'), rol: 'teamleider' })
      .execute();
    await hs
      .insertInto('melding')
      .values({ id: id('H-1'), meldingsdatum: '2026-11-04', toegewezen_aan: sub('iris'), team: id('noord') })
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

const vraag = async (pad: string, token?: string) =>
  fetch(`${basis}${pad}`, token ? { headers: { authorization: `Bearer ${token}` } } : undefined);
const token = (gebruiker: string) => gebruikers[gebruiker]?.token ?? '';

interface Regel {
  id: string;
  team: string;
  toegewezenAan: string | null;
  einddatum: string | null;
  termijnstatus: string | null;
}
const vanDezeRun = (meldingen: Regel[]) => meldingen.filter((m) => m.id.endsWith(`-${run}`));

async function teamwerkvoorraadVan(gebruiker: string): Promise<Regel[]> {
  const antwoord = await vraag('/teamwerkvoorraad?peildatum=2026-11-16', token(gebruiker));
  expect(antwoord.status).toBe(200);
  return ((await antwoord.json()) as { meldingen: Regel[] }).meldingen;
}

const auditVan = (gemeente: GemeenteId, actor: string) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .selectAll()
    .where('actor', '=', actor)
    .where('object_id', 'like', `%-${run}`)
    .execute();

describe('GET /teamwerkvoorraad', () => {
  it('tara ziet de meldingen van Team Noord, ook de niet-toegewezen, op volgorde van de termijn; niet de afgeronde', async () => {
    const regels = vanDezeRun(await teamwerkvoorraadVan('tara'));

    expect(regels.map((r) => [r.id, r.team, r.toegewezenAan])).toEqual([
      [id('T-2'), id('noord'), null],
      [id('T-1'), id('noord'), sub('fatima')],
    ]);
    expect(regels[0]).toMatchObject({ einddatum: '2026-11-23', termijnstatus: 'let op' });
  });

  it('elke regel heeft precies de vaste velden', async () => {
    const regels = vanDezeRun(await teamwerkvoorraadVan('tara'));

    for (const regel of regels) expect(Object.keys(regel).sort()).toEqual([...TEAMWERKVOORRAAD_VELDEN].sort());
  });

  it('lid van Team Zuid maakt tara niet de teamleider van Zuid: T-3 staat er niet in', async () => {
    expect(vanDezeRun(await teamwerkvoorraadVan('tara')).map((r) => r.id)).not.toContain(id('T-3'));
  });

  it('niets uit Heuvelstad, ook niet bij een team met hetzelfde ID en tara als teamleider daar', async () => {
    const regels = await teamwerkvoorraadVan('tara');

    expect(regels.map((r) => r.id)).not.toContain(id('H-1'));
    expect(await auditVan(heuvelstad, sub('tara'))).toEqual([]);
  });

  it('elke getoonde melding staat in de audit van Vlietdorp, met doel teamwerkvoorraad bekijken', async () => {
    await teamwerkvoorraadVan('tara');

    const regels = await auditVan(vlietdorp, sub('tara'));
    expect(
      regels
        .filter((r) => r.doel === 'teamwerkvoorraad bekijken' && r.handeling === 'raadplegen')
        .map((r) => r.object_id),
    ).toEqual(expect.arrayContaining([id('T-1'), id('T-2')]));
    expect(regels.map((r) => r.object_id)).not.toContain(id('T-3'));
  });

  it('zonder token: 401', async () => {
    expect((await vraag('/teamwerkvoorraad')).status).toBe(401);
  });

  it('een gemanipuleerd token (andere gemeente in de issuer): 401', async () => {
    const vervalst = vervals(token('tara'), (payload) => {
      payload['iss'] = String(payload['iss']).replace('/realms/vlietdorp', '/realms/heuvelstad');
    });

    expect((await vraag('/teamwerkvoorraad', vervalst)).status).toBe(401);
  });

  it('verkeerde rol (fatima is consulent, ook lid van Team Noord): 403, zonder auditregel', async () => {
    expect((await vraag('/teamwerkvoorraad', token('fatima'))).status).toBe(403);

    const regels = await auditVan(vlietdorp, sub('fatima'));
    expect(regels.filter((r) => r.doel === 'teamwerkvoorraad bekijken')).toEqual([]);
  });

  it('andere gemeente (iris, consulent in Heuvelstad): 403', async () => {
    expect((await vraag('/teamwerkvoorraad', token('iris'))).status).toBe(403);
  });

  it('een ongeldige peildatum: 400', async () => {
    expect((await vraag('/teamwerkvoorraad?peildatum=2026-02-30', token('tara'))).status).toBe(400);
  });
});
