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
import { GesimuleerdeBrp } from '../personen/adapters/gesimuleerde-brp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';
import { ZaakOpslag } from './adapters/database/zaak-opslag.js';
import { PersoonKoppelen } from './application/persoon-koppelen.js';

// GET /taken tegen de echte database en Keycloak (W7; ADR-0029, aanvulling 2026-12-05). Eigen meldingen met een
// achtervoegsel per run; de test kijkt alleen naar zijn eigen meldingen, want Fatima en Daan zijn gedeeld (LES-0011).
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
const taakIds: Record<string, string> = {};

async function voegOverdrachtToe(gemeente: GemeenteId, melding: string): Promise<string> {
  const rij = await databases
    .voor(gemeente)
    .insertInto('taak')
    .values({ soort: 'overdracht', melding })
    .returning('id')
    .executeTakeFirstOrThrow();
  return rij.id;
}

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
  const melding = (naam: string, toegewezenAan: string, gemeente = vlietdorp) =>
    opslag.opslaan(gemeente, { id: id(naam), meldingsdatum: '2026-11-02', toegewezenAan, team: STANDAARDTEAM });
  await melding('T-M1', fatima);
  await melding('T-M2', fatima);
  await melding('T-M3', daan);
  await melding('T-H1', iris, heuvelstad);

  // M1: een open overdracht en een afgehandelde. M2: een mogelijke dubbele persoon, via het echte koppelen.
  // M3 (van Daan) en H1 (Heuvelstad): elk een open overdracht.
  taakIds['open'] = await voegOverdrachtToe(vlietdorp, id('T-M1'));
  const af = await voegOverdrachtToe(vlietdorp, id('T-M1'));
  await databases
    .voor(vlietdorp)
    .insertInto('taakafhandeling')
    .values({ taak: af, afgehandeld_door: fatima, tijdstip: '2026-11-20T10:00:00.000Z' })
    .execute();
  taakIds['af'] = af;
  taakIds['daan'] = await voegOverdrachtToe(vlietdorp, id('T-M3'));
  taakIds['heuvelstad'] = await voegOverdrachtToe(heuvelstad, id('T-H1'));

  const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({ vlietdorp: {} }), randomUUID);
  const gegevens = {
    achternaam: `Taken-${run}`,
    voornamen: 'Sam',
    geboortedatum: '1985-02-14',
    postcode: '0000 ZZ',
    huisnummer: '7',
  };
  const zaak = new ZaakOpslag(databases);
  const elders = id('T-M0');
  await opslag.opslaan(vlietdorp, {
    id: elders,
    meldingsdatum: '2026-11-02',
    toegewezenAan: null,
    team: STANDAARDTEAM,
  });
  await zaak.binnen(vlietdorp, (o) =>
    koppelen.koppel(vlietdorp, o, elders, 'cliënt', { soort: 'zonder bsn', gegevens }),
  );
  await zaak.binnen(vlietdorp, (o) =>
    koppelen.koppel(vlietdorp, o, id('T-M2'), 'cliënt', { soort: 'zonder bsn', gegevens }),
  );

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

interface Taak {
  id: string;
  soort: string;
  melding: string;
  correctieverzoek: string | null;
  sinds: string;
}

const taken = async (gebruiker?: string) => {
  const antwoord = await fetch(`${basis}/taken`, {
    ...(gebruiker ? { headers: { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } } : {}),
  });
  return {
    status: antwoord.status,
    taken: antwoord.status === 200 ? ((await antwoord.json()) as { taken: Taak[] }).taken : [],
  };
};
const vanDezeRun = (lijst: Taak[]) => lijst.filter((t) => t.melding.endsWith(`-${run}`));

describe('GET /taken (W7)', () => {
  it('fatima: de open taken van haar meldingen; geen afgehandelde, niets van persoon of kandidaat', async () => {
    const { status, taken: lijst } = await taken('fatima');

    expect(status).toBe(200);
    const eigen = vanDezeRun(lijst);
    expect(eigen.map((t) => [t.melding, t.soort])).toEqual([
      [id('T-M1'), 'overdracht'],
      [id('T-M2'), 'mogelijke dubbele persoon'],
    ]);
    expect(eigen[0]).toMatchObject({ id: taakIds['open'], correctieverzoek: null });
    expect(eigen.map((t) => t.id)).not.toContain(taakIds['af']);
    for (const t of eigen)
      expect(Object.keys(t).sort()).toEqual(['correctieverzoek', 'id', 'melding', 'sinds', 'soort']);
    expect(JSON.stringify(eigen)).not.toContain(`Taken-${run}`);
  });

  it('zonder toewijzing: fatima ziet de taak van Daan niet, Daan wel', async () => {
    expect(vanDezeRun((await taken('fatima')).taken).map((t) => t.id)).not.toContain(taakIds['daan']);
    expect(vanDezeRun((await taken('daan')).taken).map((t) => t.id)).toEqual([taakIds['daan']]);
  });

  it('andere gemeente: iris ziet alleen de taak van Heuvelstad', async () => {
    expect(vanDezeRun((await taken('iris')).taken).map((t) => t.melding)).toEqual([id('T-H1')]);
  });

  it('per getoonde melding één auditregel raadplegen met doel onderzoek, in Vlietdorp (besluit 5)', async () => {
    const fatima = gebruikers['fatima']?.id ?? '';
    const tel = async () => {
      const regels = await databases
        .voor(vlietdorp)
        .selectFrom('audit')
        .select(['object_id', 'handeling', 'doel', 'objecttype'])
        .where('actor', '=', fatima)
        .where('object_id', 'in', [id('T-M1'), id('T-M2')])
        .execute();
      expect(
        regels.every((r) => r.handeling === 'raadplegen' && r.doel === 'onderzoek' && r.objecttype === 'melding'),
      ).toBe(true);
      return [id('T-M1'), id('T-M2')].map((m) => regels.filter((r) => r.object_id === m).length);
    };
    const [m1, m2] = await tel();
    await taken('fatima');

    expect(await tel()).toEqual([(m1 ?? 0) + 1, (m2 ?? 0) + 1]);
  });

  it('zonder token: 401', async () => {
    expect((await taken()).status).toBe(401);
  });

  it('verkeerde rol (tara is teamleider): 403', async () => {
    expect((await taken('tara')).status).toBe(403);
  });
});
