import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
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
import { BijstandAanvullen } from '../../application/bijstand-aanvullen.js';
import { BijstandBehandelen } from '../../application/bijstand-behandelen.js';
import { BijstandBeoordelen } from '../../application/bijstand-beoordelen.js';
import { BetalenHervatten } from '../../application/betalen-hervatten.js';
import { BijstandBetalen } from '../../application/bijstand-betalen.js';
import { BijstandBerekenen } from '../../application/bijstand-berekenen.js';
import { Bijstandsbesluiten } from '../../application/bijstandsbesluiten.js';
import { BijstandsbesluitVoorbereiden } from '../../application/bijstandsbesluit-voorbereiden.js';
import { BijstandsbesluitVersturen } from '../../application/bijstandsbesluit-versturen.js';
import {
  bijstandsaanvraag,
  GeheugenInkomenswerk,
  REKENING_VAN_NORA,
} from '../../application/geheugen-inkomenswerk.testhulp.js';
import type { Inkomenswerktransacties } from '../../application/inkomenswerkopslag.js';
import { BijstandVervolgen } from '../../application/bijstand-vervolgen.js';
import { InkomensdossierSluiten } from '../../application/dossier-sluiten.js';
import { VervolgbesluitVoorbereiden } from '../../application/vervolgbesluit-voorbereiden.js';
import { RekeningnummerWijzigen } from '../../application/rekeningnummer-wijzigen.js';
import { InkomensstappenBekijken } from '../../application/inkomensstappen-bekijken.js';
import { InkomenswerkVerdelen } from '../../application/inkomenswerk-verdelen.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { centen } from '../../domain/centen.js';
import { AANVULSTUKKEN, STUKKEN_NA_BESLUIT } from '../../domain/document.js';
import { TOEVOEGINGSOORTEN } from '../../domain/raadsbesluit.js';
import { LEEFVORMEN } from '../../domain/route.js';
import { StukNaBesluitToevoegen } from '../../application/stuk-na-besluit-toevoegen.js';
import { InkomenBetaalstopController } from './inkomen-betaalstop.controller.js';
import { InkomenBetalingenController } from './inkomen-betalingen.controller.js';
import { InkomensVernietigingslijst } from '../../application/vernietigingslijst.js';
import { InkomenVernietigingController } from './inkomen-vernietiging.controller.js';
import { InkomenWerkplekController } from './inkomen-werkplek.controller.js';

// De routes van Inkomen in de werkplek over HTTP (R-072 van inkomen), met de echte guards en tokencontrole en de opslag in het geheugen. De negatieve
// gevallen (security.md): zonder token 401, een lijst zonder de rol 403, en een nummer dat niet van jou is precies het antwoord van "bestaat niet".
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-22T10:00:00.000Z';
const LATER = { volgnummer: 2, versie: 0, feit: 5, bedrag: null, motivering: 'Synthetisch', aanbieden: true };

let opslag = new GeheugenInkomenswerk();
/** Elke gemeente heeft een eigen database (ADR-0003); een betaalstop en een betaling dragen daarom zelf geen gemeente. */
let vanHeuvelstad = new GeheugenInkomenswerk();
const transacties: Inkomenswerktransacties = {
  binnen: (gemeente, werk) => (gemeente === 'heuvelstad' ? vanHeuvelstad : opslag).binnen(gemeente, werk),
};
const inhoud = new GeheugenInhoudsopslag();

@Module({
  controllers: [
    InkomenWerkplekController,
    InkomenBetalingenController,
    InkomenBetaalstopController,
    InkomenVernietigingController,
  ],
  providers: [
    { provide: BijstandBehandelen, useValue: new BijstandBehandelen(transacties, inhoud, () => NU) },
    { provide: InkomenswerkVerdelen, useValue: new InkomenswerkVerdelen(transacties, () => NU) },
    { provide: InkomensstappenBekijken, useValue: new InkomensstappenBekijken(transacties, () => NU) },
    { provide: BijstandBeoordelen, useValue: new BijstandBeoordelen(transacties, () => NU) },
    { provide: BijstandAanvullen, useValue: new BijstandAanvullen(transacties, () => NU, randomUUID) },
    { provide: BetalenHervatten, useValue: new BetalenHervatten(transacties, () => NU) },
    { provide: BijstandBetalen, useValue: new BijstandBetalen(transacties, () => NU) },
    { provide: BijstandBerekenen, useValue: new BijstandBerekenen(transacties, () => NU) },
    { provide: BijstandsbesluitVoorbereiden, useValue: new BijstandsbesluitVoorbereiden(transacties, () => NU) },
    { provide: BijstandVervolgen, useValue: new BijstandVervolgen(transacties, () => NU) },
    {
      provide: StukNaBesluitToevoegen,
      useValue: new StukNaBesluitToevoegen(transacties, inhoud, () => NU, randomUUID),
    },
    { provide: InkomensdossierSluiten, useValue: new InkomensdossierSluiten(transacties, () => NU) },
    { provide: InkomensVernietigingslijst, useValue: new InkomensVernietigingslijst(transacties, () => NU) },
    { provide: VervolgbesluitVoorbereiden, useValue: new VervolgbesluitVoorbereiden(transacties, () => NU) },
    { provide: RekeningnummerWijzigen, useValue: new RekeningnummerWijzigen(transacties, () => NU, randomUUID) },
    {
      provide: Bijstandsbesluiten,
      useValue: new Bijstandsbesluiten(transacties, new GeheugenInhoudsopslag(), () => NU, 'proefversie', randomUUID),
    },
    { provide: BijstandsbesluitVersturen, useValue: new BijstandsbesluitVersturen(transacties, () => NU, randomUUID) },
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
  vanHeuvelstad = new GeheugenInkomenswerk();
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.teams = [
    { gemeente: 'vlietdorp', id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'], consulenten: ['u-ivo'] },
  ];
});

const token = (sub: string, rollen: string[], realm = 'vlietdorp') => maakToken(sleutels, { realm, sub, rollen });
const ivo = () => token('u-ivo', ['inkomensconsulent']);
const tessa = () => token('u-tessa', ['inkomensteamleider']);
const ines = () => token('u-ines', ['inkomensbesluitvormer']);

async function vraag(pad: string, bearer: string | undefined, body?: unknown, methode = 'POST') {
  const antwoord = await fetch(`${basis}/inkomen${pad}`, {
    method: body === undefined ? 'GET' : methode,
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

const ANTWOORD = { antwoord: null };
const RUST_OP = { beoordeling: 0, berekening: null, feit: 0 };
const FEIT = { gezien: 0, bekendOp: '2027-02-22', vervangt: null };
const RAADSBESLUIT = { datum: '2027-02-01', kenmerk: 'x', soort: TOEVOEGINGSOORTEN[0], verlaging: false };
const DAG = { dag: '2027-02-22' };
/** Elke route op één aanvraag, betaling of dossier, met een body die de vorm haalt; `?` is het nummer. */
const OP_NUMMER: [string, string, unknown?][] = [
  ['GET', '/aanvragen/?'],
  ['GET', '/aanvragen/?/documenten/ID-1'],
  ['POST', '/aanvragen/?/documenten', { soort: STUKKEN_NA_BESLUIT[0], inhoud: 'JVBERi0=' }],
  ['POST', '/aanvragen/?/oppakken', {}],
  ['POST', '/aanvragen/?/toewijzen', { van: null, naar: 'u-ivo' }],
  ['GET', '/aanvragen/?/beoordeling'],
  [
    'PUT',
    '/aanvragen/?/beoordeling',
    { versie: 0, kosten: ANTWOORD, noodzaak: ANTWOORD, omstandigheden: ANTWOORD, uitzondering: ANTWOORD },
  ],
  [
    'POST',
    '/aanvragen/?/feiten',
    { ...FEIT, geldtVanaf: '2027-01-01', waarde: { soort: 'leefvorm', leefvorm: LEEFVORMEN[0] } },
  ],
  [
    'POST',
    '/aanvragen/?/raadsbesluit',
    { ...FEIT, eigenBijdrage: 100, besluit: { ...RAADSBESLUIT, ontvangenDoorAdvocaat: null } },
  ],
  ['POST', '/aanvragen/?/melding', { gemeldOp: '2027-02-01', reden: 'x' }],
  ['POST', '/aanvragen/?/aanvulling', { stukken: [AANVULSTUKKEN[0]], uiterlijk: '2027-03-08' }],
  ['POST', '/aanvragen/?/ontvangst', { soort: AANVULSTUKKEN[0], ontvangenOp: '2027-02-22' }],
  ['GET', '/aanvragen/?/berekening'],
  ['POST', '/aanvragen/?/proefberekening', {}],
  ['POST', '/aanvragen/?/berekening', { gezien: 0, bijstand: 0 }],
  ['GET', '/aanvragen/?/besluit'],
  ['PUT', '/aanvragen/?/besluit', { versie: 0, rustOp: RUST_OP, aanbieden: false }],
  ['POST', '/aanvragen/?/besluit/verzending', DAG],
  ['POST', '/aanvragen/?/besluit/verzending/verbeteren', { ...DAG, reden: 'x' }],
  ['GET', '/aanvragen/?/vervolg'],
  [
    'POST',
    '/aanvragen/?/vervolg/feiten',
    { ...FEIT, nieuw: { soort: 'besluit van de Raad', eigenBijdrage: 100, besluit: RAADSBESLUIT } },
  ],
  ['POST', '/aanvragen/?/vervolg/afhandeling', { feit: 1, toelichting: 'x' }],
  ['POST', '/aanvragen/?/vervolg/stukken/ID-1/afhandeling', { toelichting: 'x' }],
  ['GET', '/aanvragen/?/vervolgbesluit'],
  ['PUT', '/aanvragen/?/vervolgbesluit', LATER],
  ['POST', '/aanvragen/?/vervolgbesluit/verzending', { volgnummer: 2, ...DAG }],
  ['POST', '/aanvragen/?/vervolgbesluit/verzending/verbeteren', { volgnummer: 2, ...DAG, reden: 'x' }],
  ['GET', '/aanvragen/?/dossier'],
  ['POST', '/aanvragen/?/sluiting', {}],
  ['GET', '/aanvragen/?/betaling'],
  ['POST', '/aanvragen/?/rekeningnummer', { gezien: 1, rekeningnummer: 'NL91ABNA0417164300' }],
  ['POST', '/aanvragen/?/vervangende-betaling', { gezien: 1, rekeningnummer: 'NL91ABNA0417164300' }],
  ['GET', '/besluiten/?'],
  ['GET', '/besluiten/?/documenten/ID-1'],
  ['POST', '/besluiten/?/vaststellen', { volgnummer: 1, versie: 1 }],
  ['POST', '/besluiten/?/terugsturen', { volgnummer: 1, versie: 1, reden: 'x' }],
  ['POST', '/vernietigingslijst/?/akkoord', {}],
  ['POST', '/vernietigingslijst/?/uitzonderen', { reden: 'x', einddatum: '2028-01-01' }],
  ['GET', '/gesloten-dossiers/?'],
];
const LIJSTEN: [string, string][] = [
  ['/werkvoorraad', 'inkomensconsulent'],
  ['/teams', 'inkomensteamleider'],
  ['/besluiten', 'inkomensbesluitvormer'],
  ['/betalingen', 'uitkeringsadministrateur'],
  ['/betalingen/aansluiting', 'uitkeringsadministrateur'],
  ['/vernietigingslijst', 'inkomensteamleider'],
  ['/vernietigingslijst/uitgezonderd', 'inkomensteamleider'],
];

describe('wie er niet bij mag: elke route op een nummer (V-I14)', () => {
  it.each(OP_NUMMER)('%s %s: precies het antwoord van een nummer dat niet bestaat', async (methode, pad, body) => {
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    const vanaf = opslag.audit.length;
    for (const [sub, rollen, realm] of [
      ['u-fatima', ['consulent', 'teamleider', 'besluitvormer'], 'vlietdorp'],
      ['u-ander', ['inkomensconsulent', 'inkomensteamleider'], 'vlietdorp'],
      // Dezelfde mensen met een token van een andere gemeente.
      ['u-ivo', ['inkomensconsulent'], 'heuvelstad'],
      ['u-tessa', ['inkomensteamleider'], 'heuvelstad'],
      ['u-ines', ['inkomensbesluitvormer'], 'heuvelstad'],
    ] as const) {
      const wie = await token(sub, [...rollen], realm);
      const [bestaat, bestaatNiet] = [
        await vraag(pad.replace('?', 'IA-1'), wie, body, methode),
        await vraag(pad.replace('?', 'IA-9'), wie, body, methode),
      ];
      expect([sub, realm, bestaat.status]).toEqual([sub, realm, 404]);
      expect(bestaat.body).toEqual(bestaatNiet.body);
    }
    expect(opslag.audit.slice(vanaf).every((a) => a.regel.handeling.endsWith('geweigerd'))).toBe(true);
    expect(opslag.audit.every((a) => a.gemeente === 'vlietdorp')).toBe(true);
    expect(vanHeuvelstad.audit.every((a) => a.gemeente === 'heuvelstad')).toBe(true);
    expect(opslag.toewijzingen).toHaveLength(1);
  });

  it.each(LIJSTEN)('GET %s in een andere gemeente: niets van Vlietdorp', async (pad, rol) => {
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    const vanaf = opslag.audit.length;
    for (const sub of ['u-ivo', 'u-tessa']) {
      const antwoord = await vraag(pad, await token(sub, [rol], 'heuvelstad'));
      expect(antwoord.status).toBe(200);
      expect(JSON.stringify(antwoord.body)).not.toMatch(/IA-1|inkomen/);
    }
    expect(opslag.audit).toHaveLength(vanaf);
  });
});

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

  it('beoordelen: de vragen, een feit, het besluit van de Raad en een eerdere melding', async () => {
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    await vraag('/aanvragen/IA-1/oppakken', await ivo(), {});
    const pad = '/aanvragen/IA-1';
    const open = { antwoord: null };
    const ja = { antwoord: 'ja', toelichting: ' Synthetisch ' };
    const invoer = { versie: 0, kosten: ja, noodzaak: open, omstandigheden: open, uitzondering: open };
    expect(await vraag(`${pad}/beoordeling`, await ivo(), invoer, 'PUT')).toMatchObject({
      status: 200,
      body: { versie: 1, antwoorden: { kosten: { antwoord: 'ja', toelichting: 'Synthetisch' } } },
    });
    expect(await vraag(`${pad}/beoordeling`, await ivo(), invoer, 'PUT')).toMatchObject({
      status: 409,
      body: { reden: 'beoordeling veranderd' },
    });

    const verzoek = { gezien: 3, bekendOp: '2027-02-22', vervangt: null };
    const besluit = { datum: '2027-02-01', kenmerk: '4AB1234', soort: 'gewone toevoeging', verlaging: true };
    const raadsbesluit = { ...verzoek, eigenBijdrage: 19_600, besluit: { ...besluit, ontvangenDoorAdvocaat: null } };
    expect(await vraag(`${pad}/raadsbesluit`, await ivo(), raadsbesluit)).toMatchObject({
      status: 200,
      body: { raadsbesluit: { eigenBijdrage: 19_600 }, opTijd: { uitkomst: 'op tijd' } },
    });
    const feit = { ...verzoek, gezien: 4, geldtVanaf: '2027-01-15', waarde: { soort: 'inkomen', bedrag: 150_000 } };
    expect(await vraag(`${pad}/feiten`, await ivo(), feit)).toMatchObject({
      status: 422,
      body: { reden: 'inkomen niet vanaf de eerste dag van een maand' },
    });
    expect((await vraag(`${pad}/feiten`, await ivo(), { ...feit, geldtVanaf: '2027-01-01' })).status).toBe(200);
    expect(await vraag(`${pad}/melding`, await ivo(), { gemeldOp: '2027-02-01', reden: 'Belde' })).toMatchObject({
      status: 200,
      body: { melding: { gemeldOp: '2027-02-01', reden: 'Belde' } },
    });
    expect(await vraag(`${pad}/beoordeling`, await ivo())).toMatchObject({ status: 200, body: { versie: 1 } });
  });

  it('R-098: de consulent legt het getekende antwoord van de partner vast, als er een partner bij de aanvraag staat', async () => {
    const pad = '/aanvragen/IA-1/feiten';
    const feit = (toestemming: string) => ({
      gezien: 3,
      bekendOp: '2027-02-22',
      vervangt: null,
      geldtVanaf: '2027-02-22',
      waarde: { soort: 'toestemming partner', toestemming },
    });
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    await vraag('/aanvragen/IA-1/oppakken', await ivo(), {});
    expect(await vraag(pad, await ivo(), feit('ja'))).toMatchObject({
      status: 422,
      body: { reden: 'geen partner bij de aanvraag' },
    });
    expect((await vraag(pad, await ivo(), feit('misschien'))).status).toBe(400);
  });

  it('om stukken vragen kan één keer, en wat per post komt, legt de consulent vast', async () => {
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    await vraag('/aanvragen/IA-1/oppakken', await ivo(), {});
    const pad = '/aanvragen/IA-1';
    const gevraagd = { stukken: ['besluit van de Raad', 'bewijs van inkomen'], uiterlijk: '2027-03-08' };
    expect(await vraag(`${pad}/aanvulling`, await ivo(), { ...gevraagd, stukken: [] })).toMatchObject({
      status: 422,
      body: { reden: 'geen stuk gekozen' },
    });
    expect(await vraag(`${pad}/aanvulling`, await ivo(), gevraagd)).toMatchObject({
      status: 200,
      body: { stand: 'wacht', viaPortaal: false },
    });
    expect(await vraag(`${pad}/aanvulling`, await ivo(), gevraagd)).toMatchObject({
      status: 409,
      body: { reden: 'aanvulling al gevraagd' },
    });
    const ontvangst = { soort: 'besluit van de Raad', ontvangenOp: '2027-02-22' };
    expect(await vraag(`${pad}/ontvangst`, await ivo(), ontvangst)).toMatchObject({
      status: 200,
      body: { stand: 'wacht', stukken: [{ ontvangenOp: '2027-02-22' }, { ontvangenOp: null }] },
    });
    expect(await vraag(pad, await ivo())).toMatchObject({
      status: 200,
      body: { beslissing: { staatStil: true }, aanvulling: { stand: 'wacht' } },
    });
  });

  it('rekenen: eerst de vragen, dan op proef, dan vastleggen', async () => {
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    await vraag('/aanvragen/IA-1/oppakken', await ivo(), {});
    const pad = '/aanvragen/IA-1';
    expect(await vraag(`${pad}/proefberekening`, await ivo(), {})).toMatchObject({
      status: 409,
      body: { reden: 'beoordeling niet klaar' },
    });
    const ja = { antwoord: 'ja' };
    const vragen = { versie: 0, kosten: ja, noodzaak: ja, omstandigheden: ja, uitzondering: { antwoord: null } };
    await vraag(`${pad}/beoordeling`, await ivo(), vragen, 'PUT');
    const besluit = { datum: '2027-02-01', kenmerk: '4AB1234', soort: 'gewone toevoeging', verlaging: true };
    await vraag(`${pad}/raadsbesluit`, await ivo(), {
      gezien: 3,
      bekendOp: '2027-02-22',
      vervangt: null,
      eigenBijdrage: 19_600,
      besluit: { ...besluit, ontvangenDoorAdvocaat: null },
    });

    // V-I1: op bijstandsniveau de hele eigen bijdrage.
    expect(await vraag(`${pad}/proefberekening`, await ivo(), {})).toMatchObject({
      status: 200,
      body: { soort: 'berekend', berekening: { bijstand: 19_600, stappen: { uitInkomen: 0 } } },
    });
    expect(await vraag(`${pad}/berekening`, await ivo(), { gezien: 0, bijstand: 1 })).toMatchObject({
      status: 409,
      body: { reden: 'uitkomst veranderd' },
    });
    const zonderHerkomst = { gezien: 0, bijstand: 19_600, andereKosten: [{ bedrag: 100, herkomst: ' ' }] };
    expect(await vraag(`${pad}/berekening`, await ivo(), zonderHerkomst)).toMatchObject({
      status: 422,
      body: { reden: 'bedrag zonder herkomst' },
    });
    expect(await vraag(`${pad}/berekening`, await ivo(), { gezien: 0, bijstand: 19_600 })).toMatchObject({
      status: 200,
      body: { volgnummer: 1, verouderd: false },
    });
    expect(await vraag(`${pad}/berekening`, await ivo())).toMatchObject({ status: 200, body: { volgnummer: 1 } });

    // R-068: het besluit rust op die beoordeling en berekening.
    const rustOp = { beoordeling: 1, berekening: 1, feit: 4 };
    expect(await vraag(`${pad}/besluit`, await ivo())).toMatchObject({
      status: 200,
      body: { stand: 'geen concept', voorstel: { soort: 'toekenning', bedrag: 19_600 }, rustOp },
    });
    const concept = { versie: 0, rustOp, aanbieden: true };
    expect(await vraag(`${pad}/besluit`, await ivo(), concept, 'PUT')).toMatchObject({
      status: 422,
      body: { reden: 'onvolledig', ontbreekt: ['motivering'] },
    });
    const motivering = 'De kosten zijn aangetoond.';
    expect(await vraag(`${pad}/besluit`, await ivo(), { ...concept, motivering }, 'PUT')).toMatchObject({
      status: 200,
      body: { stand: 'wacht op vaststellen', versie: 1, tekst: { motivering } },
    });
    expect(await vraag(`${pad}/besluit`, await ivo(), { ...concept, motivering }, 'PUT')).toMatchObject({
      status: 409,
      body: { reden: 'besluit veranderd' },
    });

    // Een ander stelt het vast; terug kan daarna niet meer.
    expect(await vraag('/besluiten', await ines())).toMatchObject({ status: 200, body: [{ id: 'IA-1' }] });
    expect(await vraag('/besluiten/IA-1', await ines())).toMatchObject({
      status: 200,
      body: { versie: 1, tekst: { kern: { soort: 'toekenning', bedrag: 19_600 } }, houdtTegen: null },
    });
    expect(
      await vraag('/besluiten/IA-1/terugsturen', await ines(), { volgnummer: 1, versie: 1, reden: ' ' }),
    ).toMatchObject({
      status: 422,
      body: { reden: 'geen reden' },
    });
    expect((await vraag('/besluiten/IA-1/vaststellen', await ines(), {})).status).toBe(400);
    expect(await vraag('/besluiten/IA-1/vaststellen', await ines(), { volgnummer: 1, versie: 1 })).toMatchObject({
      status: 200,
      body: { id: 'IA-1', kenmerk: 'B-2027-000001', dagtekening: '2027-02-22' },
    });
    expect(
      await vraag('/besluiten/IA-1/terugsturen', await ines(), { volgnummer: 1, versie: 1, reden: 'Toch' }),
    ).toMatchObject({
      status: 409,
      body: { reden: 'besluit vastgesteld' },
    });
    // Karolien stemde niet in met het portaal: de brief gaat op de post, en met die dag is het besluit bekendgemaakt.
    const verzending = `${pad}/besluit/verzending`;
    expect(await vraag(verzending, await ivo(), { dag: '22-02-2027' })).toMatchObject({
      status: 422,
      body: { reden: 'verzenddag is geen datum' },
    });
    expect(await vraag(verzending, await ivo(), { dag: '2027-02-22' })).toMatchObject({
      status: 200,
      body: { stand: 'bekendgemaakt', bekendmaking: { kanaal: 'post', bezwaarTot: '2027-04-05' } },
    });
    expect(await vraag(verzending, await ivo(), { dag: '2027-02-22' })).toMatchObject({
      status: 409,
      body: { reden: 'al bekendgemaakt' },
    });

    // R-070: daarna trekt de Raad de toevoeging in. Dat is een taak voor de consulent, en die handelt hij af.
    const nieuw = { soort: 'toevoeging ingetrokken', reden: 'onjuiste gegevens', geldtVanaf: '2027-02-22' };
    const vast = { gezien: 4, bekendOp: '2027-02-22', vervangt: null };
    const vervolg = `${pad}/vervolg`;
    expect(await vraag(`${vervolg}/feiten`, await ivo(), { ...vast, nieuw })).toMatchObject({
      status: 200,
      body: { gezien: 5, taken: [{ soort: 'toevoeging ingetrokken', feit: 5 }] },
    });
    const teruggave = { soort: 'teruggave', bedrag: 100, betaaldDoor: 'Raad', stuk: ' ', geldtVanaf: '2027-02-22' };
    const zonderStuk = { ...vast, gezien: 5, nieuw: teruggave };
    expect(await vraag(`${vervolg}/feiten`, await ivo(), zonderStuk)).toMatchObject({
      status: 422,
      body: { reden: 'geen stuk' },
    });
    const gedaan = { feit: 5, toelichting: 'Synthetisch' };
    expect((await vraag(`${vervolg}/afhandeling`, await ivo(), gedaan)).status).toBe(200);
    expect(await vraag(`${vervolg}/afhandeling`, await ivo(), gedaan)).toMatchObject({
      status: 409,
      body: { reden: 'niets af te handelen' },
    });
    expect(await vraag(vervolg, await ivo())).toMatchObject({ status: 200, body: { gezien: 5, taken: [] } });

    // Het tweede besluit: nu is er niets terug te vorderen (R-070).
    const later = `${pad}/vervolgbesluit`;
    expect(await vraag(later, await ivo())).toMatchObject({
      status: 200,
      body: { volgnummer: 2, versie: 0, belet: 'niets terug te vorderen', kern: null },
    });
    expect(await vraag(later, await ivo(), LATER, 'PUT')).toMatchObject({
      status: 409,
      body: { reden: 'niets terug te vorderen' },
    });
    expect(await vraag(`${later}/verzending`, await ivo(), { volgnummer: 2, dag: '2027-02-22' })).toMatchObject({
      status: 409,
      body: { reden: 'nog niet vastgesteld' },
    });

    // R-071: is er niets meer te doen, dan sluit de consulent het dossier.
    expect(await vraag(`${pad}/dossier`, await ivo())).toMatchObject({
      status: 200,
      body: { geslotenOp: null, openstaand: ['betaling niet uitgevoerd'], bezwaarTot: '2027-04-05' },
    });
    expect(await vraag(`${pad}/sluiting`, await ivo(), {})).toMatchObject({
      status: 409,
      body: { reden: 'er staat nog iets open', openstaand: ['betaling niet uitgevoerd'] },
    });
    const kenmerk = opslag.betaalopdrachten[0]?.kenmerk ?? '';
    opslag.betaalverloop[kenmerk] = { pogingen: [], systeemstand: 'uitgevoerd', weigerreden: null };
    expect(await vraag(`${pad}/sluiting`, await ivo(), {})).toMatchObject({ status: 200, body: { geslotenOp: NU } });
    expect(await vraag(`${pad}/sluiting`, await ivo(), {})).toMatchObject({
      status: 409,
      body: { reden: 'dossier al gesloten' },
    });
    const zaaknummer = opslag.aanvragen[0]?.aanvraag.zaaknummer ?? '';
    for (const bearer of [await ivo(), await tessa()]) {
      expect(await vraag(`/gesloten-dossiers/${zaaknummer}`, bearer)).toMatchObject({
        status: 200,
        body: { id: 'IA-1', zaaknummer, geslotenOp: NU, consulent: 'u-ivo' },
      });
    }
    expect((await vraag(`/gesloten-dossiers/${zaaknummer}`, await token('u-wim', ['consulent']))).status).toBe(404);
  });

  it('R-073: de vernietigingslijst en een oordeel; een verzoek dat niet klopt geeft 400, zonder de waarde', async () => {
    const pad = '/vernietigingslijst';
    expect(await vraag(pad, await tessa())).toMatchObject({ status: 200, body: [] });
    expect(await vraag(`${pad}/uitgezonderd`, await tessa())).toMatchObject({ status: 200, body: [] });
    for (const lijst of [pad, `${pad}/uitgezonderd`]) {
      expect((await vraag(lijst, undefined)).status).toBe(401);
      for (const rollen of [['teamleider'], ['inkomensconsulent'], ['uitkeringsadministrateur']]) {
        expect((await vraag(lijst, await token('u-tessa', rollen))).status).toBe(403);
      }
    }
    const uitzondering = { reden: 'Synthetisch', einddatum: '2027-12-31' };
    for (const [oordeel, body] of [
      ['akkoord', { geenBezwaar: true }],
      ['uitzonderen', uitzondering],
    ] as const) {
      expect(await vraag(`${pad}/IA-1/${oordeel}`, await tessa(), body)).toMatchObject({
        status: 409,
        body: { reden: 'niet op de lijst' },
      });
      for (const bearer of [await ivo(), await token('u-tessa', ['teamleider'])]) {
        expect((await vraag(`${pad}/IA-1/${oordeel}`, bearer, body)).status).toBe(404);
      }
      const fout = await vraag(`${pad}/IA-1/${oordeel}`, await tessa(), { ...body, opmerking: 'Belde' });
      expect(fout.status).toBe(400);
      expect(JSON.stringify(fout.body)).not.toContain('Belde');
    }
    expect(await vraag(`${pad}/IA-1/uitzonderen`, await tessa(), { ...uitzondering, vervangt: 1 })).toMatchObject({
      status: 409,
      body: { reden: 'uitzondering geldt niet meer' },
    });
    expect((await vraag(`${pad}/IA-1/uitzonderen`, await tessa(), { ...uitzondering, vervangt: 0 })).status).toBe(400);
    const geenDag = { ...uitzondering, einddatum: '2027-02-30' };
    expect((await vraag(`${pad}/IA-1/uitzonderen`, await tessa(), geenDag)).status).toBe(400);
  });

  it.each([
    ['/proefberekening', 'POST', { andereKosten: [{ bedrag: 1448.05, herkomst: 'nota' }] }],
    ['/berekening', 'POST', { bijstand: 19_600 }],
    ['/feiten', 'POST', { waarde: { soort: 'eigen bijdrage', bedrag: 19_600 } }],
    ['/feiten', 'POST', { waarde: { soort: 'inkomen', bedrag: 1448.05 } }],
    ['/raadsbesluit', 'POST', { eigenBijdrage: 19_600 }],
    ['/aanvulling', 'POST', { stukken: ['Belde'], uiterlijk: '2027-03-08' }],
    ['/ontvangst', 'POST', { soort: 'besluit van de Raad' }],
    ['/melding', 'POST', { gemeldOp: '01-02-2027', reden: 'Belde' }],
    ['/beoordeling', 'PUT', { versie: 0 }],
    ['/besluit/verzending', 'POST', { dag: 'Belde' }],
    ['/besluit', 'PUT', { versie: 0, motivering: 'Belde', aanbieden: true }],
    ['/vervolg/feiten', 'POST', { nieuw: { soort: 'teruggave', bedrag: 1448.05, stuk: 'Belde' } }],
    ['/vervolg/feiten', 'POST', { nieuw: { soort: 'inkomen', bedrag: 19_600 } }],
    ['/vervolg/afhandeling', 'POST', { feit: 0, toelichting: 'Belde' }],
    ['/vervolg/stukken/ID-1/afhandeling', 'POST', { feit: 5, toelichting: 'Belde' }],
    ['/documenten', 'POST', { soort: 'bewijs van inkomen', inhoud: 'Belde' }],
    ['/vervolgbesluit', 'PUT', { ...LATER, volgnummer: 1 }],
    ['/vervolgbesluit', 'PUT', { ...LATER, bedrag: 1448.05 }],
    ['/vervolgbesluit', 'PUT', { ...LATER, hoogstens: 22_800 }],
    ['/vervolgbesluit/verzending', 'POST', { dag: '2027-02-22', motivering: 'Belde' }],
  ])('een verzoek op %s dat niet klopt geeft 400, zonder de waarde', async (pad, methode, body) => {
    const verzoek = { gezien: 3, bekendOp: '2027-02-22', vervangt: null, geldtVanaf: '2027-01-01', ...body };
    const antwoord = await vraag(`/aanvragen/IA-1${pad}`, await ivo(), verzoek, methode);
    expect(antwoord.status).toBe(400);
    expect(JSON.stringify(antwoord.body)).not.toMatch(/1448|19600|Belde/);
  });

  it('V-I14: ook beoordelen en vastleggen geven 404 voor wie de aanvraag niet heeft', async () => {
    const [ander, wmo] = [await ivo(), await token('u-wim', ['consulent'])];
    const melding = { gemeldOp: '2027-02-01', reden: 'Belde' };
    for (const bearer of [ander, wmo]) {
      expect((await vraag('/aanvragen/IA-1/beoordeling', bearer)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/melding', bearer, melding)).status).toBe(404);
      const gevraagd = { stukken: ['besluit van de Raad'], uiterlijk: '2027-03-08' };
      expect((await vraag('/aanvragen/IA-1/aanvulling', bearer, gevraagd)).status).toBe(404);
      const ontvangst = { soort: 'besluit van de Raad', ontvangenOp: '2027-02-22' };
      expect((await vraag('/aanvragen/IA-1/ontvangst', bearer, ontvangst)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/berekening', bearer)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/besluit', bearer)).status).toBe(404);
      const concept = { versie: 0, rustOp: { beoordeling: 0, berekening: null, feit: 3 }, aanbieden: false };
      expect((await vraag('/aanvragen/IA-1/besluit', bearer, concept, 'PUT')).status).toBe(404);
      const verzending = await vraag('/aanvragen/IA-1/besluit/verzending', bearer, { dag: '2027-02-22' });
      expect(verzending.status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/betaling', bearer)).status).toBe(404);
      const vast = { gezien: 3, bekendOp: '2027-02-22', vervangt: null };
      const nieuw = { soort: 'toevoeging ingetrokken', reden: 'onjuiste gegevens', geldtVanaf: '2027-02-22' };
      const klaar = { feit: 1, toelichting: 'Belde' };
      expect((await vraag('/aanvragen/IA-1/vervolg', bearer)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/vervolg/feiten', bearer, { ...vast, nieuw })).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/vervolg/afhandeling', bearer, klaar)).status).toBe(404);
      const stuk = '/aanvragen/IA-1/vervolg/stukken/ID-1/afhandeling';
      expect((await vraag(stuk, bearer, { toelichting: 'Belde' })).status).toBe(404);
      const post = { soort: 'bewijs van teruggave', inhoud: Buffer.from('%PDF-1.7').toString('base64') };
      expect((await vraag('/aanvragen/IA-1/documenten', bearer, post)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/vervolgbesluit', bearer)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/dossier', bearer)).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/sluiting', bearer, {})).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/vervolgbesluit', bearer, LATER, 'PUT')).status).toBe(404);
      const opDePost = { volgnummer: 2, dag: '2027-02-22' };
      expect((await vraag('/aanvragen/IA-1/vervolgbesluit/verzending', bearer, opDePost)).status).toBe(404);
      for (const pad of ['rekeningnummer', 'vervangende-betaling']) {
        const nummer = { gezien: 1, rekeningnummer: 'NL20INGB0001234567' };
        expect((await vraag(`/aanvragen/IA-1/${pad}`, bearer, nummer)).status).toBe(404);
      }
      expect((await vraag('/betalingen', bearer)).status).toBe(403);
      expect((await vraag(`/betalingen/${'f'.repeat(32)}/vrijgeven`, bearer, { rekening: 1 })).status).toBe(404);
      const opnieuw = `/betalingen/${'f'.repeat(32)}/opnieuw-aanbieden`;
      expect((await vraag(opnieuw, bearer, { poging: 1 })).status).toBe(404);
      const buitenom = `/betalingen/${'f'.repeat(32)}/buiten-het-systeem-betaald`;
      expect((await vraag(buitenom, bearer, { betaaldOp: '2027-02-22', toelichting: 'Belde' })).status).toBe(404);
      expect((await vraag('/besluiten', bearer)).status).toBe(403);
      expect((await vraag('/besluiten/IA-1', bearer)).status).toBe(404);
      expect((await vraag('/besluiten/IA-1/documenten/ID-1', bearer)).status).toBe(404);
      expect((await vraag('/besluiten/IA-1/vaststellen', bearer, { volgnummer: 1, versie: 1 })).status).toBe(404);
      expect(
        (await vraag('/besluiten/IA-1/terugsturen', bearer, { volgnummer: 1, versie: 1, reden: 'Reden' })).status,
      ).toBe(404);
      expect((await vraag('/aanvragen/IA-1/proefberekening', bearer, {})).status).toBe(404);
      expect((await vraag('/aanvragen/IA-1/berekening', bearer, { gezien: 0, bijstand: 0 })).status).toBe(404);
    }
    expect([opslag.meldingen, opslag.aanvulverzoeken]).toEqual([[], []]);
  });

  it('R-069: de uitkeringsadministrateur geeft een betaling vrij; een verzoek dat niet klopt geeft 400, een eigen zaak 422', async () => {
    const kenmerk = 'a'.repeat(32);
    const udo = await token('u-udo', ['uitkeringsadministrateur']);
    const bij = { aanvraag: 'IA-1', volgnummer: 1, actor: 'u-ines', tijdstip: NU };
    opslag.betaalopdrachten = [
      {
        kenmerk,
        aanvraag: 'IA-1',
        besluit: 1,
        bedrag: centen(19_600),
        naam: 'Nora Synthetisch',
        rekeningnummer: REKENING_VAN_NORA,
        vervangt: null,
        actor: 'u-ines',
        tijdstip: NU,
      },
    ];
    const [bekendgemaaktOp, bezwaarTot] = [kalenderdatum('2027-02-22'), kalenderdatum('2027-04-05')];
    opslag.bekendmakingen = [{ ...bij, kanaal: 'portaal', bekendgemaaktOp, bezwaarTot }];
    opslag.besluiten = [{ ...bij, versie: 1 } as never];

    expect(await vraag('/betalingen', udo)).toMatchObject({
      status: 200,
      body: { staatStil: false, betalingen: [{ kenmerk, stand: 'klaargezet' }] },
    });
    expect(await vraag('/betalingen/aansluiting?maand=2027-02', udo)).toMatchObject({
      status: 200,
      body: { maand: '2027-02-01', dagen: [], buitenHetSysteem: { aantal: 0, totaal: 0 } },
    });
    for (const query of ['maand=2027-13', 'maand=2027-02-01', 'maand=', 'maand=2027-02&naam=Nora']) {
      expect((await vraag(`/betalingen/aansluiting?${query}`, udo)).status).toBe(400);
    }
    expect((await vraag('/betalingen/aansluiting', await token('u-ivo', ['inkomensconsulent']))).status).toBe(403);
    const elders = await token('u-udo', ['uitkeringsadministrateur'], 'heuvelstad');
    for (const [wat, body] of [
      ['vrijgeven', { rekening: 1 }],
      ['opnieuw-aanbieden', { poging: 1 }],
      ['buiten-het-systeem-betaald', { betaaldOp: '2027-02-22', toelichting: 'Synthetisch' }],
    ] as const) {
      expect((await vraag(`/betalingen/${kenmerk}/${wat}`, elders, body)).status, `${wat} in Heuvelstad`).toBe(404);
    }
    const geefVrij = async (bearer: string, body: unknown) => vraag(`/betalingen/${kenmerk}/vrijgeven`, bearer, body);
    for (const body of [{}, { rekening: 0 }, { rekening: 1, bedrag: 19_600 }]) {
      expect((await geefVrij(udo, body)).status).toBe(400);
    }
    const eigen = await token('u-ines', ['inkomensbesluitvormer', 'uitkeringsadministrateur']);
    expect(await geefVrij(eigen, { rekening: 1 })).toMatchObject({ status: 422, body: { reden: 'eigen zaak' } });
    expect((await geefVrij(udo, { rekening: 2 })).status).toBe(409);
    expect(await geefVrij(udo, { rekening: 1 })).toMatchObject({ status: 200, body: { stand: 'vrijgegeven' } });
    expect(await geefVrij(udo, { rekening: 1 })).toMatchObject({ status: 409, body: { reden: 'al vrijgegeven' } });

    const opnieuw = (body: unknown) => vraag(`/betalingen/${kenmerk}/opnieuw-aanbieden`, udo, body);
    expect((await opnieuw({})).status).toBe(400);
    expect(await opnieuw({ poging: 1 })).toMatchObject({ status: 409, body: { reden: 'niet opnieuw aan te bieden' } });
    const poging = { nummer: 1, tijdstip: '2027-02-10T10:00:00.000Z', nietBekend: true };
    opslag.betaalverloop = { [kenmerk]: { pogingen: [poging], systeemstand: null, weigerreden: null } };
    expect(await opnieuw({ poging: 1 })).toMatchObject({
      status: 200,
      body: { stand: 'onbekend', opnieuwVanaf: null },
    });

    const buitenom = (body: unknown) => vraag(`/betalingen/${kenmerk}/buiten-het-systeem-betaald`, udo, body);
    const gedaan = { betaaldOp: '2027-02-22', toelichting: 'Synthetisch' };
    for (const body of [{}, { ...gedaan, betaaldOp: '2027-02-30' }, { ...gedaan, bedrag: 19_600 }]) {
      expect((await buitenom(body)).status).toBe(400);
    }
    expect(await buitenom(gedaan)).toMatchObject({ status: 409, body: { reden: 'betaling niet af te handelen' } });
    opslag.betaalverloop = { [kenmerk]: { pogingen: [poging], systeemstand: 'geweigerd', weigerreden: 'anders' } };
    expect(await buitenom({ ...gedaan, betaaldOp: '2027-02-21' })).toMatchObject({
      status: 422,
      body: { reden: 'betaald vóór het besluit' },
    });
    expect(await buitenom(gedaan)).toMatchObject({ status: 200, body: { stand: 'buiten het systeem betaald' } });
    expect((await vraag('/betalingen', udo)).body).toEqual({ staatStil: false, betalingen: [] });
  });

  describe('R-069: de betaalstop na een herstel', () => {
    const [zonderBesluit, gevonden] = ['a'.repeat(32), 'b'.repeat(32)];
    const udo = (realm?: string) => token('u-udo', ['uitkeringsadministrateur'], realm);
    const wijzigingen: [string, unknown][] = [
      [`/betaalstop/BS-1/betalingen/${zonderBesluit}/nagegaan`, {}],
      [`/betaalstop/BS-1/gevonden/${gevonden}`, { zaaknummer: null }],
      ['/betaalstop/BS-1/hervatten', {}],
    ];
    const audit = (van: GeheugenInkomenswerk) => van.audit.map(({ gemeente, regel }) => [gemeente, regel.handeling]);
    const stand = () => [opslag.nagegaan, opslag.gevonden, opslag.hervattingen, opslag.betaalstops];

    /** Er is een betaling zonder besluit om na te gaan, en een die alleen het financiële systeem nog kent. */
    beforeEach(() => {
      const bij = { naam: 'Nora Synthetisch', rekeningnummer: REKENING_VAN_NORA, bedrag: centen(19_600) };
      opslag.betaalstops = [{ id: 'BS-1', betalingenBekend: true, sinds: null, begonnenOp: NU }];
      opslag.betaalopdrachten = [
        { ...bij, kenmerk: zonderBesluit, aanvraag: 'IA-1', besluit: 1, vervangt: null, actor: 'u-ines', tijdstip: NU },
      ];
      const poging = { nummer: 1, tijdstip: NU, nietBekend: false };
      opslag.betaalverloop = {
        [zonderBesluit]: { pogingen: [poging], systeemstand: 'uitgevoerd', weigerreden: null },
      };
      opslag.gevonden = [{ ...bij, kenmerk: gevonden, ontvangenOp: NU, stand: 'uitgevoerd', uitkomst: null }];
    });

    it('de uitkeringsadministrateur gaat na, koppelt en zet het betalen weer aan', async () => {
      expect(await vraag('/betaalstop', await udo())).toMatchObject({
        status: 200,
        body: { stil: { stop: 'BS-1', wachtOp: 'betalingen nog koppelen' } },
      });
      expect(await vraag('/betaalstop/BS-1/hervatten', await udo(), {})).toMatchObject({
        status: 409,
        body: { reden: 'betalingen nog koppelen' },
      });
      for (const [pad, body] of wijzigingen) expect((await vraag(pad, await udo(), body)).status, pad).toBe(204);
      expect(await vraag('/betaalstop', await udo())).toMatchObject({ status: 200, body: { stil: null } });
    });

    it('zonder token 401; met een andere rol geen lijst (403), en verder 404 met een auditregel', async () => {
      const voor = structuredClone(stand());
      for (const [pad, body] of [['/betaalstop', undefined], ...wijzigingen] as [string, unknown][]) {
        expect((await vraag(pad, undefined, body)).status, pad).toBe(401);
      }
      expect(opslag.audit).toEqual([]);
      const rollen = ['inkomensconsulent', 'inkomensteamleider', 'inkomensbesluitvormer', 'consulent', 'beheerder'];
      for (const rol of rollen) {
        const bearer = await token('u-ander', [rol]);
        expect((await vraag('/betaalstop', bearer)).status, rol).toBe(403);
        opslag.audit = [];
        for (const [pad, body] of wijzigingen) expect((await vraag(pad, bearer, body)).status, pad).toBe(404);
        expect(audit(opslag)).toEqual([
          ['vlietdorp', 'nagaan na een herstel geweigerd'],
          ['vlietdorp', 'geen aanvraag na een herstel geweigerd'],
          ['vlietdorp', 'betalen hervatten geweigerd'],
        ]);
      }
      expect(stand()).toEqual(voor);
    });

    it('een andere gemeente ziet geen stop, en krijgt op haar nummer hetzelfde antwoord als op een dat niet bestaat', async () => {
      const voor = structuredClone(stand());
      const vanElders = await udo('heuvelstad');
      expect(await vraag('/betaalstop', vanElders)).toMatchObject({ status: 200, body: { stil: null } });
      for (const [pad, body] of wijzigingen) {
        const antwoord = await vraag(pad, vanElders, body);
        expect(antwoord, pad).toMatchObject({ status: 409, body: { reden: 'betalen staat niet stil' } });
        expect(antwoord.body).toEqual((await vraag(pad.replace('BS-1', 'BS-9'), vanElders, body)).body);
      }
      expect(stand()).toEqual(voor);
      expect(opslag.audit).toEqual([]);
      expect(new Set(audit(vanHeuvelstad).map(([gemeente]) => gemeente))).toEqual(new Set(['heuvelstad']));
      expect(vanHeuvelstad.audit).toHaveLength(6);
    });

    it('een verzoek dat niet klopt geeft 400, zonder de waarde', async () => {
      for (const body of [{}, { zaaknummer: '' }, { zaaknummer: null, opmerking: 'Belde' }]) {
        const antwoord = await vraag(`/betaalstop/BS-1/gevonden/${gevonden}`, await udo(), body);
        expect(antwoord.status).toBe(400);
        expect(JSON.stringify(antwoord.body)).not.toContain('Belde');
      }
      expect((await vraag('/betaalstop/BS%201/hervatten', await udo(), {})).status).toBe(400);
    });
  });

  it('R-069: de consulent legt een ander rekeningnummer vast; geen antwoord en geen fout noemt een nummer', async () => {
    await vraag('/aanvragen/IA-1/toewijzen', await tessa(), { van: null, naar: 'u-ivo' });
    await vraag('/aanvragen/IA-1/oppakken', await ivo(), {});
    const pad = '/aanvragen/IA-1';
    expect(await vraag(`${pad}/betaling`, await ivo())).toMatchObject({
      status: 200,
      body: { rekening: 1, stand: null, mogelijk: 'wijzigen' },
    });
    const wijzig = async (body: unknown) => vraag(`${pad}/rekeningnummer`, await ivo(), body);
    for (const body of [{ gezien: 1 }, { gezien: -1, rekeningnummer: 'NL20INGB0001234567' }]) {
      expect((await wijzig(body)).status).toBe(400);
    }
    const fout = await wijzig({ gezien: 1, rekeningnummer: 'NL21INGB0001234567' });
    expect(fout).toMatchObject({ status: 422, body: { reden: 'rekeningnummer klopt niet' } });
    const goed = await wijzig({ gezien: 1, rekeningnummer: 'nl20 ingb 0001 2345 67' });
    expect(goed).toMatchObject({ status: 200, body: { rekening: 2 } });
    expect(JSON.stringify([fout.body, goed.body])).not.toContain('INGB');
    expect(
      await vraag(`${pad}/vervangende-betaling`, await ivo(), { gezien: 2, rekeningnummer: REKENING_VAN_NORA }),
    ).toMatchObject({ status: 409, body: { reden: 'niets te vervangen' } });
  });
});

// Waar ligt het werk (R-085, ADR-0053): dezelfde opzet als stappen.controller.test.ts van de Wmo.
describe('waar het werk ligt, over HTTP', () => {
  const OVERZICHT = '/teams/stappen';
  const EEN_DAG = { peildatum: '2027-02-22', terugblikVanaf: '2026-11-23' };
  const TOEWIJZEN = '/teams/inkomen/stappen/toewijzen';

  it('geeft Tessa de stappen van haar team, zonder te bewaren', async () => {
    const { status, body, kop } = await vraag(OVERZICHT, await tessa());
    expect([status, kop.get('cache-control')]).toEqual([200, 'no-store']);
    expect(body).toMatchObject({ teams: [{ id: 'inkomen', naam: 'Team Inkomen' }] });
    const lijst = await vraag(TOEWIJZEN, await tessa());
    expect(lijst).toMatchObject({ status: 200, body: { stap: 'toewijzen', zaken: [{}] } });
  });

  it.each([OVERZICHT, TOEWIJZEN])('%s: zonder token 401, een andere rol 403, en geen auditregel', async (pad) => {
    expect((await vraag(pad, undefined)).status).toBe(401);
    for (const rol of ['inkomensconsulent', 'inkomensbesluitvormer', 'teamleider', 'jeugdteamleider', 'beheerder']) {
      expect((await vraag(pad, await token('u-tessa', [rol]))).status).toBe(403);
    }
    expect(opslag.audit).toEqual([]);
  });

  it('dezelfde gebruiker in een andere gemeente ziet geen team van deze gemeente', async () => {
    const { status, body } = await vraag(OVERZICHT, await token('u-tessa', ['inkomensteamleider'], 'heuvelstad'));
    expect([status, body]).toEqual([200, { ...EEN_DAG, teams: [] }]);
    expect([opslag.audit, vanHeuvelstad.audit]).toEqual([[], []]);
  });

  it('een ander team en een andere gemeente geven allebei 404, met een auditregel in de eigen gemeente', async () => {
    const elders = await vraag('/teams/inkomen-2/stappen/toewijzen', await tessa());
    const andereGemeente = await vraag(TOEWIJZEN, await token('u-tessa', ['inkomensteamleider'], 'heuvelstad'));
    expect([elders.status, andereGemeente.status]).toEqual([404, 404]);
    expect(elders.body).toEqual(andereGemeente.body);
    expect(opslag.audit).toMatchObject([{ regel: { objecttype: 'inkomensteam', objectId: 'inkomen-2' } }]);
    expect(vanHeuvelstad.audit).toMatchObject([{ regel: { objecttype: 'inkomensteam', objectId: 'inkomen' } }]);
  });

  it('een stap die Inkomen niet heeft, is 400', async () => {
    for (const stap of ['onderzoek', 'antwoord', 'x']) {
      expect((await vraag(`/teams/inkomen/stappen/${stap}`, await tessa())).status).toBe(400);
    }
    expect(opslag.audit).toEqual([]);
  });
});
