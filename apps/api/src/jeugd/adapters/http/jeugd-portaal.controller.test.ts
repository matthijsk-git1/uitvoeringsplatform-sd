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
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../../../personen/adapters/gesimuleerde-brp.js';
import { type Gezagsaanwijzing, NagebootsteGezagsbron } from '../../../personen/adapters/nagebootste-gezagsbron.js';
import { TESTINWONERS, TESTKINDEREN } from '../../../personen/adapters/testinwoners.js';
import { EIGEN_JEUGDAANVRAAG_VELDEN, EigenJeugdaanvragen } from '../../application/eigen-jeugdaanvragen.js';
import { GeheugenJeugdopslag } from '../../application/geheugen-jeugdopslag.testhulp.js';
import { JeugddocumentenVoorDeOuder } from '../../application/jeugddocumenten-ouder.js';
import { JeugdhulpAanvragen } from '../../application/jeugdhulp-aanvragen.js';
import { JeugdInstemmen } from '../../application/jeugd-instemmen.js';
import { KinderenToetsen } from '../../application/kinderen-toetsen.js';
import { KIND_VELDEN, KinderenTonen } from '../../application/kinderen-tonen.js';
import { HmacKindsleutels } from '../kindsleutel.js';
import { JeugdPortaalController } from './jeugd-portaal.controller.js';

// De routes van Jeugd in het portaal over HTTP (R-037 tot en met R-039 in docs/context/jeugd/regels.md), met de echte guards
// en tokencontrole en de opslag in het geheugen. De negatieve gevallen (security.md): zonder token 401, de verkeerde rol 403,
// en voor een ouder zonder gezag, een andere gemeente en een stille bron precies het antwoord van "bestaat niet" (JG-I1).
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-08T09:15:00.000Z';

let opslag = new GeheugenJeugdopslag();
let aanwijzingen: Gezagsaanwijzing[] = [];
// Alleen Vlietdorp heeft gegevens; een andere gemeente begint leeg.
const perGemeente: GeheugenJeugdopslag['binnen'] = (gemeente, werk) =>
  (gemeente === 'vlietdorp' ? opslag : new GeheugenJeugdopslag()).binnen(gemeente, werk);
const transacties = { binnen: perGemeente };
let teller = 0;
const nieuwId = () => String((teller += 1));
const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);
const sleutelmaker = new HmacKindsleutels('een synthetisch geheim van genoeg tekens');
const inhoud = new GeheugenInhoudsopslag();
const toets = new KinderenToetsen(new NagebootsteGezagsbron(async () => aanwijzingen), brp, transacties, nieuwId);

@Module({
  controllers: [JeugdPortaalController],
  providers: [
    { provide: KinderenTonen, useValue: new KinderenTonen(toets, transacties, sleutelmaker, () => NU) },
    {
      provide: JeugdhulpAanvragen,
      useValue: new JeugdhulpAanvragen(toets, transacties, sleutelmaker, brp, () => NU, nieuwId),
    },
    { provide: EigenJeugdaanvragen, useValue: new EigenJeugdaanvragen(toets, transacties, () => NU) },
    { provide: JeugdInstemmen, useValue: new JeugdInstemmen(toets, transacties, () => NU) },
    {
      provide: JeugddocumentenVoorDeOuder,
      useValue: new JeugddocumentenVoorDeOuder(toets, transacties, inhoud, () => NU),
    },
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
  opslag = new GeheugenJeugdopslag();
  aanwijzingen = [];
});

const ouder = (account: 'karolien' | 'karel', realm = 'vlietdorp') =>
  maakToken(sleutels, { realm, sub: `sub-${account}`, rollen: ['inwoner'], bsn: TESTINWONERS[account].bsn });

async function vraag(pad: string, token: string | undefined, body?: unknown) {
  const antwoord = await fetch(`${basis}/portaal/jeugd${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token !== undefined && { authorization: `Bearer ${token}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const tekst = await antwoord.text();
  return { status: antwoord.status, body: (tekst === '' ? null : JSON.parse(tekst)) as unknown, kop: antwoord.headers };
}

const aanvraag = (kind: string, extra: object = {}) => ({
  kind,
  voorziening: 'jeugdhulp-ambulant',
  hulpvraag: 'Synthetische hulpvraag',
  ...extra,
});
async function sleutelVanKyona(): Promise<string> {
  const { body } = await vraag('/kinderen', await ouder('karolien'));
  return (body as { sleutel: string }[])[0]?.sleutel ?? '';
}

describe('/portaal/jeugd', () => {
  it('de route van een bevoegde ouder: kind kiezen, aanvragen, terugzien', async () => {
    const token = await ouder('karolien');
    const kinderen = await vraag('/kinderen', token);
    expect(kinderen.status).toBe(200);
    expect(kinderen.kop.get('cache-control')).toBe('no-store');
    expect(kinderen.body).toEqual([{ sleutel: expect.any(String), voornaam: 'Kyona', leeftijd: 7 }]);
    expect(Object.keys((kinderen.body as object[])[0] ?? {}).sort()).toEqual([...KIND_VELDEN].sort());

    const ingediend = await vraag('/aanvragen', token, aanvraag(await sleutelVanKyona(), { instemmingPortaal: true }));
    expect(ingediend.status).toBe(201);
    const { id } = ingediend.body as { id: string };
    expect(ingediend.body).toMatchObject({ ontvangstbevestiging: { datumVanOntvangst: '2027-02-08' } });

    expect(((await vraag('/aanvragen', token)).body as { id: string }[]).map((a) => a.id)).toEqual([id]);
    const heel = await vraag(`/aanvragen/${id}`, token);
    expect(heel.status).toBe(200);
    expect(Object.keys(heel.body as object).sort()).toEqual([...EIGEN_JEUGDAANVRAAG_VELDEN].sort());
    const alles = JSON.stringify([kinderen.body, ingediend.body, heel.body]);
    for (const bsn of [TESTKINDEREN.kyona.bsn, TESTINWONERS.karolien.bsn]) expect(alles).not.toContain(bsn);
  });

  it('JG-I1: een ouder zonder gezag, een andere gemeente en een stille bron krijgen precies "bestaat niet"', async () => {
    const sleutel = await sleutelVanKyona();
    const token = await ouder('karolien');
    const { id } = (await vraag('/aanvragen', token, aanvraag(sleutel))).body as { id: string };
    const bestaatNiet = await vraag('/aanvragen/JA-bestaat-niet', token);
    expect(bestaatNiet.status).toBe(404);

    const karel = await ouder('karel');
    const elders = await ouder('karolien', 'heuvelstad');
    const weigeringen = [
      await vraag(`/aanvragen/${id}`, karel),
      await vraag('/aanvragen', karel, aanvraag(sleutel)),
      await vraag(`/aanvragen/${id}`, elders),
      await vraag('/aanvragen', elders, aanvraag(sleutel)),
    ];
    aanwijzingen = [
      { kind: TESTKINDEREN.kyona.persoonslijst, antwoord: 'niet bereikbaar', gezagsdragers: [], inOnderzoek: false },
    ];
    weigeringen.push(await vraag(`/aanvragen/${id}`, token), await vraag('/aanvragen', token, aanvraag(sleutel)));

    for (const { status, body } of weigeringen)
      expect({ status, body }).toEqual({ status: 404, body: bestaatNiet.body });
    for (const pad of ['/kinderen', '/aanvragen']) {
      for (const wie of [karel, elders, token]) expect((await vraag(pad, wie)).body).toEqual([]);
    }
    expect(opslag.aanvragen).toHaveLength(1);
  });

  it('later alsnog instemmen: 204; daarna en na het vaststellen 409 met de reden; voor een ander "bestaat niet"', async () => {
    const token = await ouder('karolien');
    const { id } = (await vraag('/aanvragen', token, aanvraag(await sleutelVanKyona()))).body as { id: string };
    const bestaatNiet = await vraag('/aanvragen/JA-bestaat-niet', token);
    for (const wie of [await ouder('karel'), await ouder('karolien', 'heuvelstad')]) {
      const { status, body } = await vraag(`/aanvragen/${id}/instemming`, wie, {});
      expect({ status, body }).toEqual({ status: 404, body: bestaatNiet.body });
    }
    expect((await vraag(`/aanvragen/${id}/instemming`, undefined, {})).status).toBe(401);
    expect((await vraag('/aanvragen/a%20b/instemming', token, {})).status).toBe(400);
    expect(opslag.instemmingen).toEqual([]);

    expect(await vraag(`/aanvragen/${id}/instemming`, token, {})).toMatchObject({ status: 204, body: null });
    expect(await vraag(`/aanvragen/${id}/instemming`, token, {})).toMatchObject({
      status: 409,
      body: { reden: 'al ingestemd' },
    });
    opslag.instemmingen = [];
    opslag.vastgesteld.add(id);
    expect(await vraag(`/aanvragen/${id}/instemming`, token, {})).toMatchObject({
      status: 409,
      body: { reden: 'al vastgesteld' },
    });
  });

  it('JG-S1: een BSN of een ander extra veld geeft 400, en er ontstaat niets', async () => {
    const token = await ouder('karolien');
    const sleutel = await sleutelVanKyona();
    opslag.audit = [];
    for (const body of [
      aanvraag(sleutel, { bsn: TESTKINDEREN.kyona.bsn }),
      aanvraag(sleutel, { ouder: 'P-1' }),
      aanvraag(TESTKINDEREN.kyona.bsn),
      aanvraag(sleutel, { hulpvraag: ' ' }),
      // Zonder instemming met berichten komt er geen mail, dus hoort er ook geen adres bij.
      aanvraag(sleutel, { emailadres: 'karolien@example.org' }),
      {},
    ]) {
      const { status, body: antwoord } = await vraag('/aanvragen', token, body);
      expect(status).toBe(400);
      expect(JSON.stringify(antwoord)).not.toContain(TESTKINDEREN.kyona.bsn);
    }
    expect((await vraag('/aanvragen/a%20b', token)).status).toBe(400);
    expect(opslag.aanvragen).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('een onbekende voorziening, een ongeldig e-mailadres en een gemeente zonder Jeugdteam: 422 met een reden', async () => {
    const token = await ouder('karolien');
    const sleutel = await sleutelVanKyona();
    expect(await vraag('/aanvragen', token, aanvraag(sleutel, { voorziening: 'verblijf' }))).toMatchObject({
      status: 422,
      body: { reden: 'onbekende voorziening' },
    });
    const metAdres = aanvraag(sleutel, { instemmingPortaal: true, emailadres: 'karolien@' });
    const ongeldig = await vraag('/aanvragen', token, metAdres);
    expect(ongeldig).toMatchObject({ status: 422, body: { reden: 'geen geldig e-mailadres' } });
    expect(JSON.stringify(ongeldig.body)).not.toContain('karolien@');
    opslag.team = undefined;
    expect(await vraag('/aanvragen', token, aanvraag(sleutel))).toMatchObject({
      status: 422,
      body: { reden: 'gemeente niet ingesteld' },
    });
  });

  it('een gedeeld document: in de lijst, en als bijlage; niet voor een ander en niet zonder vrijgave (R-042)', async () => {
    const token = await ouder('karolien');
    const { id } = (await vraag('/aanvragen', token, aanvraag(await sleutelVanKyona()))).body as { id: string };
    const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');
    const bewaard = await inhoud.bewaar(parseGemeente('vlietdorp', namen), PDF);
    const document = {
      id: 'JD-1',
      aanvraag: id,
      soort: 'informatie van school' as const,
      mediatype: 'application/pdf' as const,
      grootte: bewaard.grootte,
      sha256: bewaard.sha256,
      objectsleutel: bewaard.sleutel,
      objectversie: bewaard.versie,
      toegevoegdOp: NU,
    };
    opslag.documenten = [
      { ...document, vrijgegevenOp: NU },
      { ...document, id: 'JD-2', vrijgegevenOp: null },
    ];
    const lijst = await vraag(`/aanvragen/${id}/documenten`, token);
    expect(lijst).toMatchObject({ status: 200, body: [{ id: 'JD-1', soort: 'informatie van school' }] });
    expect(JSON.stringify(lijst.body)).not.toMatch(/JD-2|obj-|v1|sha256/);

    const haal = (nummer: string, wie: string) =>
      fetch(`${basis}/portaal/jeugd/aanvragen/${id}/documenten/${nummer}`, {
        headers: { authorization: `Bearer ${wie}` },
      });
    const bijlage = await haal('JD-1', token);
    expect(bijlage.status).toBe(200);
    expect(bijlage.headers.get('content-disposition')).toBe('attachment; filename="document-JD-1.pdf"');
    expect(bijlage.headers.get('cache-control')).toBe('no-store');
    expect(new Uint8Array(await bijlage.arrayBuffer())).toEqual(PDF);

    const bestaatNiet = await (await haal('JD-9', token)).json();
    for (const [nummer, wie] of [
      ['JD-2', token],
      ['JD-1', await ouder('karel')],
      ['JD-1', await ouder('karolien', 'heuvelstad')],
    ] as const) {
      const geweigerd = await haal(nummer, wie);
      expect([geweigerd.status, await geweigerd.json()]).toEqual([404, bestaatNiet]);
    }
    for (const wie of [await ouder('karel'), await ouder('karolien', 'heuvelstad')]) {
      expect(await vraag(`/aanvragen/${id}/documenten`, wie)).toMatchObject({ status: 404, body: bestaatNiet });
    }
  });

  it.each([
    '/kinderen',
    '/aanvragen',
    '/aanvragen/JA-1',
    '/aanvragen/JA-1/documenten',
    '/aanvragen/JA-1/documenten/JD-1',
  ])('%s: zonder token 401, een medewerker 403', async (pad) => {
    expect((await vraag(pad, undefined)).status).toBe(401);
    for (const rol of ['consulent', 'teamleider', 'toetser', 'besluitvormer', 'beheerder']) {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', sub: 'u-1', rollen: [rol] });
      expect((await vraag(pad, token)).status, rol).toBe(403);
    }
  });

  it('aanvragen: zonder token 401, een medewerker 403', async () => {
    expect((await vraag('/aanvragen', undefined, {})).status).toBe(401);
    const token = await maakToken(sleutels, { realm: 'vlietdorp', sub: 'u-1', rollen: ['consulent'] });
    expect((await vraag('/aanvragen', token, {})).status).toBe(403);
  });
});
