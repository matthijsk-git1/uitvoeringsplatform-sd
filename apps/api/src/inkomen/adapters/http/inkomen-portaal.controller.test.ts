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
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../../personen/adapters/testinwoners.js';
import { GeheugenInhoudsopslag } from '../../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { InkomensdocumentToevoegen } from '../../application/inkomensdocument-toevoegen.js';
import { BijstandAanvragen } from '../../application/bijstand-aanvragen.js';
import { PartnertoestemmingGeven } from '../../application/partnertoestemming-geven.js';
import { BijstandInstemmen } from '../../application/bijstand-instemmen.js';
import { EIGEN_BIJSTANDSAANVRAAG_VELDEN, EigenBijstandsaanvragen } from '../../application/eigen-bijstandsaanvragen.js';
import { GeheugenInkomensopslag } from '../../application/geheugen-inkomensopslag.testhulp.js';
import { InkomenPortaalController } from './inkomen-portaal.controller.js';

// De routes van Inkomen in het portaal over HTTP (R-060 tot en met R-062 en R-072 van inkomen), met de echte guards en tokencontrole en de opslag
// in het geheugen. De negatieve gevallen (security.md): zonder token 401, de verkeerde rol 403, en voor een ander of een andere gemeente precies
// het antwoord van "bestaat niet".
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-08T09:15:00.000Z';

let opslag = new GeheugenInkomensopslag();
/** Elke gemeente heeft een eigen opslag; die van Heuvelstad begint leeg. */
let vanHeuvelstad = new GeheugenInkomensopslag();
const perGemeente: GeheugenInkomensopslag['binnen'] = (gemeente, werk) =>
  (gemeente === 'vlietdorp' ? opslag : vanHeuvelstad).binnen(gemeente, werk);
const transacties = { binnen: perGemeente };
let teller = 0;
const inhoud = new GeheugenInhoudsopslag();

@Module({
  controllers: [InkomenPortaalController],
  providers: [
    {
      provide: BijstandAanvragen,
      useValue: new BijstandAanvragen(
        transacties,
        new GesimuleerdeBrp(SYNTHETISCHE_BRP),
        () => NU,
        () => String((teller += 1)),
      ),
    },
    {
      provide: InkomensdocumentToevoegen,
      useValue: new InkomensdocumentToevoegen(
        transacties,
        inhoud,
        () => NU,
        () => String((teller += 1)),
      ),
    },
    { provide: EigenBijstandsaanvragen, useValue: new EigenBijstandsaanvragen(transacties, () => NU) },
    { provide: BijstandInstemmen, useValue: new BijstandInstemmen(transacties, () => NU) },
    { provide: PartnertoestemmingGeven, useValue: new PartnertoestemmingGeven(transacties, () => NU) },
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
  opslag = new GeheugenInkomensopslag();
  vanHeuvelstad = new GeheugenInkomensopslag();
});

const inwoner = (account: 'karolien' | 'karel' | 'anita', realm = 'vlietdorp') =>
  maakToken(sleutels, { realm, sub: `sub-${account}`, rollen: ['inwoner'], bsn: TESTINWONERS[account].bsn });

async function vraag(pad: string, token: string | undefined, body?: unknown) {
  const antwoord = await fetch(`${basis}/portaal/inkomen${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token !== undefined && { authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const tekst = await antwoord.text();
  return {
    status: antwoord.status,
    body: tekst === '' ? undefined : (JSON.parse(tekst) as unknown),
    kop: antwoord.headers,
  };
}

const VAN_KAREL = {
  soort: 'gegevens',
  bsn: TESTINWONERS.karel.bsn,
  geboortedatum: TESTINWONERS.karel.geboortedatum,
};
const AANVRAAG = {
  leefvorm: 'alleen',
  inkomensmaand: '2027-01-01',
  maandinkomen: 144_805,
  getoondeGrens: 826_500,
  vermogen: null,
  rekeningnummer: 'NL91 ABNA 0417 1643 00',
  instemmingPortaal: true,
};

describe('/portaal/inkomen', () => {
  it('de route van een inwoner: het formulier, aanvragen en terugzien', async () => {
    const token = await inwoner('karolien');
    const formulier = await vraag('/formulier', token);
    expect(formulier).toMatchObject({
      status: 200,
      body: { formulier: { inkomensmaand: '2027-01-01', vermogensgrens: 826_500 } },
    });
    expect(formulier.kop.get('cache-control')).toBe('no-store');
    const ingediend = await vraag('/aanvragen', token, AANVRAAG);
    expect(ingediend).toMatchObject({
      status: 201,
      body: { ontvangstbevestiging: { beslissing: { einddatum: '2027-04-05' }, behandeling: null } },
    });
    const { id } = ingediend.body as { id: string };
    expect(await vraag('/aanvragen', token)).toMatchObject({ status: 200, body: [{ id }] });
    const detail = await vraag(`/aanvragen/${id}`, token);
    expect(detail.status).toBe(200);
    expect(Object.keys(detail.body as object).sort()).toEqual([...EIGEN_BIJSTANDSAANVRAAG_VELDEN].sort());
  });

  it('aanvragen in een andere gemeente komt niet in Vlietdorp terecht', async () => {
    const elders = await inwoner('anita', 'heuvelstad');
    expect((await vraag('/formulier', elders)).status).toBe(200);
    expect(await vraag('/aanvragen', elders, AANVRAAG)).toMatchObject({ status: 201 });
    expect([vanHeuvelstad.aanvragen.length, opslag.aanvragen.length]).toEqual([1, 0]);
    expect(await vraag('/aanvragen', await inwoner('karolien'))).toMatchObject({ status: 200, body: [] });
  });

  it('kan aanvragen in deze gemeente niet, dan is het formulier leeg en geeft aanvragen 422', async () => {
    opslag.team = undefined;
    const token = await inwoner('karolien');
    expect(await vraag('/formulier', token)).toMatchObject({ status: 200, body: { formulier: null } });
    expect(await vraag('/aanvragen', token, AANVRAAG)).toMatchObject({
      status: 422,
      body: { reden: 'gemeente niet ingesteld' },
    });
  });

  it.each([
    ['de naam van een partner (V-I16, punt 3)', { partner: { naam: 'Synthetisch' } }],
    ['meer over een partner dan nodig', { partner: { ...VAN_KAREL, naam: 'Synthetisch' } }],
    ['een partner zonder geboortedatum', { partner: { soort: 'gegevens', bsn: TESTINWONERS.karel.bsn } }],
    ['een reden van een medewerker', { partner: { soort: 'pensioenleeftijd' } }],
    ['een BSN', { bsn: TESTINWONERS.karel.bsn }],
    ['een bedrag met een komma', { maandinkomen: 1448.05 }],
    ['een negatief bedrag', { vermogen: -1 }],
    ['een maand die niet bestaat', { inkomensmaand: '2027-13-01' }],
    ['een onbekende leefvorm', { leefvorm: 'weet niet' }],
    ['een ontbrekend antwoord', { maandinkomen: undefined }],
  ])('weigert %s met 400, zonder een waarde te noemen', async (_, over) => {
    const antwoord = await vraag('/aanvragen', await inwoner('karolien'), { ...AANVRAAG, ...over });
    expect(antwoord).toMatchObject({ status: 400, body: { message: 'Ongeldige aanvraag' } });
    expect(opslag.aanvragen).toEqual([]);
  });

  it('een fout rekeningnummer geeft 422 met de reden, zonder het nummer', async () => {
    const antwoord = await vraag('/aanvragen', await inwoner('karolien'), {
      ...AANVRAAG,
      rekeningnummer: 'NL91ABNA0417164301',
    });
    expect(antwoord).toMatchObject({ status: 422, body: { reden: 'geen geldig rekeningnummer' } });
    expect(JSON.stringify(antwoord.body)).not.toContain('ABNA');
  });

  it('dezelfde inzending geeft weer 201; met een andere inhoud 409 (ADR-0046)', async () => {
    const token = await inwoner('karolien');
    const body = { ...AANVRAAG, inzending: '6f8b7f0a-0000-4000-8000-000000000004' };
    const eerste = await vraag('/aanvragen', token, body);
    expect((await vraag('/aanvragen', token, body)).body).toEqual(eerste.body);
    expect(await vraag('/aanvragen', token, { ...body, maandinkomen: 1 })).toMatchObject({
      status: 409,
      body: { reden: 'al ontvangen' },
    });
  });

  it('het besluit van de Raad: 201, terug te zien zonder inhoud; een ander krijgt 404 (R-060)', async () => {
    const token = await inwoner('karolien');
    const { id } = (await vraag('/aanvragen', token, AANVRAAG)).body as { id: string };
    const pad = `/aanvragen/${id}/documenten`;
    const pdf = { inhoud: Buffer.from(`%PDF-1.7 ${'x'.repeat(200 * 1024)}`).toString('base64') };
    const ontvangen = await vraag(pad, token, pdf);
    expect(ontvangen).toMatchObject({ status: 201, body: { soort: 'besluit van de Raad', toegevoegdOp: NU } });
    expect((await vraag(`/aanvragen/${id}`, token)).body).toMatchObject({ documenten: [ontvangen.body] });

    const bestaatNiet = await vraag('/aanvragen/IA-bestaat-niet/documenten', token, pdf);
    expect(bestaatNiet.status).toBe(404);
    for (const ander of [await inwoner('karel'), await inwoner('karolien', 'heuvelstad')]) {
      const antwoord = await vraag(pad, ander, pdf);
      expect([antwoord.status, antwoord.body]).toEqual([404, bestaatNiet.body]);
    }
    expect(opslag.documenten).toHaveLength(1);
  });

  it.each([
    ['geen PDF, JPEG of PNG', { inhoud: Buffer.from('tekst').toString('base64') }, 422, 'alleen PDF, JPEG of PNG'],
    ['een leeg bestand', { inhoud: '' }, 422, 'het document is leeg'],
    [
      'een stuk waar niet om is gevraagd',
      { soort: 'bewijs van inkomen', inhoud: 'JVBERi0=' },
      422,
      'stuk niet gevraagd',
    ],
    ['een andere soort', { soort: 'paspoort', inhoud: 'JVBERi0=' }, 400, undefined],
    ['een bestandsnaam erbij', { inhoud: 'JVBERi0=', naam: 'echtscheiding.pdf' }, 400, undefined],
    ['geen base64', { inhoud: 'geen base64!' }, 400, undefined],
  ])('weigert als document %s', async (_, body, status, reden) => {
    const token = await inwoner('karolien');
    const { id } = (await vraag('/aanvragen', token, AANVRAAG)).body as { id: string };
    const antwoord = await vraag(`/aanvragen/${id}/documenten`, token, body);
    expect([antwoord.status, (antwoord.body as { reden?: string }).reden]).toEqual([status, reden]);
    expect(opslag.documenten).toEqual([]);
  });

  it('later alsnog instemmen: 204, een tweede keer 409, en een ander krijgt 404 (R-060)', async () => {
    const token = await inwoner('karolien');
    const { id } = (await vraag('/aanvragen', token, { ...AANVRAAG, instemmingPortaal: false })).body as { id: string };
    const pad = `/aanvragen/${id}/instemming`;
    for (const ander of [await inwoner('karel'), await inwoner('karolien', 'heuvelstad')]) {
      expect((await vraag(pad, ander, {})).status).toBe(404);
    }
    expect(await vraag(`/aanvragen/${id}`, token)).toMatchObject({
      body: { instemmingPortaal: false, kanNogInstemmen: true },
    });
    expect(await vraag(pad, token, {})).toMatchObject({ status: 204, body: undefined });
    expect(await vraag(`/aanvragen/${id}`, token)).toMatchObject({
      body: { instemmingPortaal: true, kanNogInstemmen: false },
    });
    expect(await vraag(pad, token, {})).toMatchObject({
      status: 409,
      body: { reden: 'al ingestemd' },
    });
  });

  it('V-I40: alleen de partner geeft toestemming: 204, en ieder ander krijgt de 404 van een nummer dat niet bestaat (R-098)', async () => {
    const met = { ...AANVRAAG, leefvorm: 'met partner', getoondeGrens: 1_653_000, partner: VAN_KAREL };
    const ingediend = await vraag('/aanvragen', await inwoner('karolien'), met);
    expect(ingediend.status).toBe(201);
    const pad = `/aanvragen/${(ingediend.body as { id: string }).id}/toestemming`;
    const ja = { toestemming: 'ja' };
    const bestaatNiet = await vraag('/aanvragen/IA-bestaat-niet/toestemming', await inwoner('karel'), ja);
    expect(bestaatNiet.status).toBe(404);
    for (const ander of [await inwoner('karolien'), await inwoner('karel', 'heuvelstad'), await inwoner('anita')]) {
      const antwoord = await vraag(pad, ander, ja);
      expect([antwoord.status, antwoord.body]).toEqual([404, bestaatNiet.body]);
    }
    expect((await vraag(pad, await inwoner('karel'), { toestemming: 'misschien' })).status).toBe(400);
    expect(await vraag(pad, await inwoner('karel'), ja)).toMatchObject({ status: 204, body: undefined });
    opslag.vastgesteld.add((ingediend.body as { id: string }).id);
    expect(await vraag(pad, await inwoner('karel'), { toestemming: 'nee' })).toMatchObject({
      status: 409,
      body: { reden: 'al vastgesteld' },
    });
  });

  it('klopt het BSN van de partner niet met de geboortedatum, dan 422 zonder te zeggen wat er mis is (R-098)', async () => {
    const met = { ...AANVRAAG, leefvorm: 'met partner', getoondeGrens: 1_653_000 };
    const partners = [
      { ...VAN_KAREL, geboortedatum: '1990-01-01' },
      { ...VAN_KAREL, bsn: '123' },
    ];
    for (const partner of partners) {
      const antwoord = await vraag('/aanvragen', await inwoner('karolien'), { ...met, partner });
      expect(antwoord).toMatchObject({ status: 422, body: { reden: 'partner niet gevonden' } });
      expect(JSON.stringify(antwoord.body)).not.toMatch(/1990|999|123/);
    }
    expect(opslag.aanvragen).toEqual([]);
  });

  it('een ander, een andere gemeente en een nummer dat niet bestaat geven precies dezelfde 404', async () => {
    const { body } = await vraag('/aanvragen', await inwoner('karolien'), AANVRAAG);
    const { id } = body as { id: string };
    const bestaatNiet = await vraag('/aanvragen/IA-bestaat-niet', await inwoner('karolien'));
    expect(bestaatNiet.status).toBe(404);
    for (const token of [await inwoner('karel'), await inwoner('karolien', 'heuvelstad')]) {
      const antwoord = await vraag(`/aanvragen/${id}`, token);
      expect([antwoord.status, antwoord.body]).toEqual([404, bestaatNiet.body]);
      expect(await vraag('/aanvragen', token)).toMatchObject({ status: 200, body: [] });
    }
    expect((await vraag('/aanvragen/geen%20nummer', await inwoner('karolien'))).status).toBe(400);
  });

  it.each([
    ['GET', '/formulier', undefined],
    ['POST', '/aanvragen', AANVRAAG],
    ['GET', '/aanvragen', undefined],
    ['GET', '/aanvragen/IA-1', undefined],
    ['POST', '/aanvragen/IA-1/documenten', { inhoud: 'JVBERi0=' }],
    ['POST', '/aanvragen/IA-1/instemming', {}],
    ['POST', '/aanvragen/IA-1/toestemming', { toestemming: 'ja' }],
  ])('%s %s: zonder token 401, en voor een medewerker 403, ook van Inkomen zelf', async (_, pad, body) => {
    expect((await vraag(pad, undefined, body)).status).toBe(401);
    for (const rol of ['inkomensconsulent', 'consulent', 'beheerder']) {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', sub: `u-${rol}`, rollen: [rol] });
      expect((await vraag(pad, token, body)).status, rol).toBe(403);
    }
  });
});
