import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../../../app-instellingen.js';
import { AuthenticatieModule } from '../../../authenticatie/authenticatie.module.js';
import { leesAuthenticatieConfiguratie } from '../../../authenticatie/configuratie.js';
import {
  AUDIENCE,
  KEYCLOAK_URL,
  maakTestSleutels,
  maakToken,
  type TestSleutels,
} from '../../../authenticatie/sleutels.testhulp.js';
import { TokenControle } from '../../../authenticatie/token-controle.js';
import { GeheugenInhoudsopslag } from '../../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { BijstandBehandelen } from '../../application/bijstand-behandelen.js';
import { bijstandsaanvraag, GeheugenInkomenswerk } from '../../application/geheugen-inkomenswerk.testhulp.js';
import type { Inkomenswerktransacties } from '../../application/inkomenswerkopslag.js';
import { InkomenswerkVerdelen } from '../../application/inkomenswerk-verdelen.js';
import { InkomenWerkplekController } from './inkomen-werkplek.controller.js';

// De routes van Inkomen in de werkplek over HTTP (R-072 van inkomen), met de echte guards en tokencontrole en de opslag in het geheugen. De negatieve
// gevallen (security.md): zonder token 401, een lijst zonder de rol 403, en een nummer dat niet van jou is precies het antwoord van "bestaat niet".
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-22T10:00:00.000Z';

let opslag = new GeheugenInkomenswerk();
const transacties: Inkomenswerktransacties = { binnen: (gemeente, werk) => opslag.binnen(gemeente, werk) };
const inhoud = new GeheugenInhoudsopslag();

@Module({
  controllers: [InkomenWerkplekController],
  providers: [
    { provide: BijstandBehandelen, useValue: new BijstandBehandelen(transacties, inhoud, () => NU) },
    { provide: InkomenswerkVerdelen, useValue: new InkomenswerkVerdelen(transacties, () => NU) },
  ],
})
class TestModule {}

let sleutels: TestSleutels;
let app: INestApplication;
let basis: string;

beforeAll(async () => {
  sleutels = await maakTestSleutels(namen);
  const controle = new TokenControle(
    leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten),
    sleutels.bron,
  );
  const module = await Test.createTestingModule({ imports: [AuthenticatieModule, TestModule] })
    .overrideProvider(TokenControle)
    .useValue(controle)
    .compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});
afterAll(async () => {
  await app?.close();
});
beforeEach(() => {
  opslag = new GeheugenInkomenswerk();
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.teams = [
    { gemeente: 'vlietdorp', id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'], consulenten: ['u-ivo'] },
  ];
});

const token = (sub: string, rollen: string[], realm = 'vlietdorp') => maakToken(sleutels, { realm, sub, rollen });
const ivo = () => token('u-ivo', ['inkomensconsulent']);
const tessa = () => token('u-tessa', ['inkomensteamleider']);

async function vraag(pad: string, bearer: string | undefined, body?: unknown) {
  const antwoord = await fetch(`${basis}/inkomen${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(bearer !== undefined && { authorization: `Bearer ${bearer}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const tekst = await antwoord.text();
  const json = antwoord.headers.get('content-type')?.includes('json') === true;
  return { status: antwoord.status, body: json ? (JSON.parse(tekst) as unknown) : tekst, kop: antwoord.headers };
}

describe('bijzondere bijstand in de werkplek, over HTTP', () => {
  it('toewijzen, de lijsten, openen en oppakken', async () => {
    expect(await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' })).toMatchObject({
      status: 200,
      body: { id: 'IA-1', consulent: 'u-ivo' },
    });
    expect(await vraag('/werkvoorraad', await ivo())).toMatchObject({ status: 200, body: [{ id: 'IA-1' }] });
    expect(await vraag('/teams', await tessa())).toMatchObject({ status: 200, body: [{ id: 'inkomen' }] });
    expect(await vraag('/aanvragen/IA-1', await ivo())).toMatchObject({ status: 200, body: { stand: 'toegewezen' } });
    expect(await vraag('/aanvragen/IA-1/oppakken', await ivo(), {})).toMatchObject({
      status: 200,
      body: { id: 'IA-1', stand: 'in behandeling' },
    });
  });

  it('een document is een download die de browser niet bewaart', async () => {
    const pdf = new TextEncoder().encode('%PDF-1.7 synthetisch');
    const bewaard = await inhoud.bewaar(parseGemeente('vlietdorp', namen), pdf);
    opslag.documenten = [
      {
        id: 'ID-1',
        aanvraag: 'IA-1',
        soort: 'besluit van de Raad',
        mediatype: 'application/pdf',
        grootte: bewaard.grootte,
        sha256: bewaard.sha256,
        objectsleutel: bewaard.sleutel,
        objectversie: bewaard.versie,
        door: 'p-nora',
        herkomst: 'inwoner',
        toegevoegdOp: NU,
      },
    ];
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    const antwoord = await vraag('/aanvragen/IA-1/documenten/ID-1', await ivo());
    expect(antwoord).toMatchObject({ status: 200, body: '%PDF-1.7 synthetisch' });
    expect(antwoord.kop.get('content-disposition')).toContain('attachment');
    expect(antwoord.kop.get('cache-control')).toContain('no-store');
  });

  it('de lijsten: zonder token 401, zonder de rol 403', async () => {
    for (const lijst of ['/werkvoorraad', '/teams']) {
      expect((await vraag(lijst, undefined)).status).toBe(401);
      for (const rol of ['consulent', 'jeugdconsulent', 'beheerder', 'inkomensbesluitvormer']) {
        expect((await vraag(lijst, await token('u-ander', [rol]))).status, `${rol} ${lijst}`).toBe(403);
      }
    }
    expect((await vraag('/werkvoorraad', await tessa())).status).toBe(403);
    expect((await vraag('/teams', await ivo())).status).toBe(403);
  });

  it('V-I14: een nummer dat niet van jou is, geeft hetzelfde antwoord als een nummer dat niet bestaat', async () => {
    const nietBestaand = await vraag('/aanvragen/IA-9', await ivo());
    expect(nietBestaand.status).toBe(404);
    const anderen = [
      await ivo(), // niet aan hem toegewezen
      await token('u-fatima', ['consulent']),
      await token('u-jasmijn', ['jeugdconsulent']),
      await token('u-ivo', ['inkomensconsulent'], 'heuvelstad'),
    ];
    for (const bearer of anderen) {
      expect((await vraag('/aanvragen/IA-1', bearer)).body).toEqual(nietBestaand.body);
      expect((await vraag('/aanvragen/IA-1/documenten/ID-1', bearer)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/oppakken', bearer, {})).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/toewijzen', bearer, { van: null, naar: 'u-ivo' })).status).toBe(404);
    }
    expect(opslag.toewijzingen).toEqual([]);
  });

  it('een verouderde lijst 409, een invoerfout 422, met de reden; een verzoek dat niet klopt 400', async () => {
    const wijsToe = async (body: unknown) => vraag('/aanvragen/IA-1/toewijzen', await tessa(), body);
    await wijsToe({ van: null, naar: 'u-ivo' });
    expect(await wijsToe({ van: null, naar: 'u-ivo' })).toMatchObject({
      status: 409,
      body: { reden: 'toewijzing veranderd' },
    });
    expect(await wijsToe({ van: 'u-ivo', naar: '' })).toMatchObject({
      status: 422,
      body: { reden: 'consulent ontbreekt' },
    });
    expect((await wijsToe({ van: 'u-ivo', naar: 'u-ivo', team: 'x' })).status).toBe(400);
    expect((await vraag('/aanvragen/IA%201', await ivo())).status).toBe(400);
  });
});
