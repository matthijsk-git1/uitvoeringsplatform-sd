import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pasInstellingenToe } from '../../../app-instellingen.js';
import type { AuditRegel } from '../../../audit/audittrail.js';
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
import { type GemeenteId, parseGemeente } from '../../../gemeente/gemeente.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import {
  type NieuwOordeel,
  VernietigingOordelen,
  VernietigingslijstBekijken,
  type Vernietigingslijsttransacties,
} from '../../application/vernietigingslijst.js';
import type { Vernietigingsoordeel } from '../../domain/vernietigingslijst.js';
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import { VernietigingslijstController } from './vernietigingslijst.controller.js';
import { zaaknummerBij } from '../../../testhulp/zaaknummer.testhulp.js';

// De routes van de vernietigingslijst over HTTP (R-035; ADR-0041), met de echte guards en tokencontrole, en een opslag
// in het geheugen per gemeente. De negatieve gevallen: zonder, verlopen of vervalst token 401; een consulent, een
// inwoner of een beheerder 403 zonder auditregel; een teamleider van een ander team of uit een andere gemeente 404
// met een auditregel. Tegen de echte database: vernietigingslijst.integratie.test.ts. Synthetische ID's.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2042-02-17T09:00:00+01:00';

const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
const oordelen: (NieuwOordeel & { gemeente: GemeenteId })[] = [];
const gelezen: GemeenteId[] = [];
/** M-1 is uitgezonderd; uit bij het begin van elke test. */
let uitgezonderd = false;
const UITZONDERING: Vernietigingsoordeel = {
  volgnummer: 7,
  oordeel: 'uitzondering',
  dag: kalenderdatum('2042-02-16'),
  door: 'u-tara',
  laatsteWijziging: kalenderdatum('2027-02-15'),
  einddatum: kalenderdatum('2042-06-30'),
};

/** Vlietdorp heeft M-1 in team noord (teamleider u-tara); team zuid heeft u-tim. Heuvelstad heeft niets. */
const transacties: Vernietigingslijsttransacties = {
  binnen: async (gemeente, werk) => {
    gelezen.push(gemeente);
    const hier = gemeente === 'vlietdorp';
    const leiders: Record<string, string> = hier ? { 'u-tara': 'noord', 'u-tim': 'zuid' } : { 'u-tara': 'noord' };
    return werk({
      teamsAlsTeamleider: async (medewerker) => (leiders[medewerker] ? [leiders[medewerker]] : []),
      kandidaten: async (teams) =>
        hier && teams.includes('noord')
          ? [{ melding: 'M-1', zaaknummer: zaaknummerBij('M-1'), bekendgemaaktOp: kalenderdatum('2027-02-15') }]
          : [],
      categorieen: async () => [
        {
          nummer: '8.1.1',
          omschrijving: 'Wmo-voorziening verstrekt',
          bewaartermijnJaren: 15,
          grondslag: 'Wmo 2015 art. 5.3.4',
          resultaat: 'verstrekt',
        },
      ],
      vergrendelMelding: async (id) =>
        hier && id === 'M-1' ? { team: 'noord', zaaknummer: zaaknummerBij(id) } : undefined,
      teamrollenVan: async (team, medewerker) => (leiders[medewerker] === team ? ['teamleider'] : []),
      zaken: async (meldingen) =>
        new Map(
          hier && meldingen.includes('M-1')
            ? [
                [
                  'M-1',
                  {
                    afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2027-02-15') },
                    toegekendTot: kalenderdatum('2028-02-29'),
                    sporen: [
                      {
                        tijdstip: '2027-02-15T11:00:00+01:00',
                        handeling: 'vaststellen',
                        actortype: 'medewerker',
                        objecttype: 'beschikking',
                        doel: 'besluit nemen',
                      },
                    ],
                  },
                ],
              ]
            : [],
        ),
      oordelen: async () => new Map(uitgezonderd ? [['M-1', [UITZONDERING]]] : []),
      uitzonderingen: async () => new Map([[7, { reden: 'Er loopt een klacht', door: 'Tara Synthetisch' }]]),
      voegOordeelToe: async (oordeel) => void oordelen.push({ ...oordeel, gemeente }),
      schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
    });
  },
};

@Module({
  controllers: [VernietigingslijstController],
  providers: [
    {
      provide: VernietigingslijstBekijken,
      useValue: new VernietigingslijstBekijken(transacties, () => kalenderdatum('2042-02-17')),
    },
    { provide: VernietigingOordelen, useValue: new VernietigingOordelen(transacties, () => NU) },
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
  audit.length = 0;
  oordelen.length = 0;
  gelezen.length = 0;
  uitgezonderd = false;
});

const ROUTES = [
  ['GET', '/vernietigingslijst'],
  ['GET', '/vernietigingslijst/uitgezonderd'],
  ['POST', '/vernietigingslijst/M-1/akkoord'],
  ['POST', '/vernietigingslijst/M-1/uitzonderen'],
] as const;

async function vraag(methode: string, pad: string, token?: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const tara = () => maakToken(sleutels, { realm: 'vlietdorp', rollen: ['teamleider'], sub: 'u-tara' });
const M1 = {
  zaak: 'M-1',
  zaaknummer: '2027-000001',
  categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
  grondslag: 'Wmo 2015 art. 5.3.4',
  laatsteWijziging: '2027-02-15',
  vroegsteDagVanVernietigen: '2042-02-15',
  toegekendTot: '2028-02-29',
  stand: 'wacht op controle',
};

describe('de routes van de vernietigingslijst (R-035, ADR-0041)', () => {
  it('GET /vernietigingslijst: Tara ziet M-1 met vaste velden, met no-store en één auditregel', async () => {
    const antwoord = await vraag('GET', '/vernietigingslijst', await tara());

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({ peildatum: '2042-02-17', zaken: [M1] });
    expect(audit.map((a) => `${a.gemeente} ${a.regel.actor} ${a.regel.handeling} ${a.regel.objectId}`)).toEqual([
      'vlietdorp u-tara raadplegen M-1',
    ]);
  });

  it('GET /vernietigingslijst?peildatum=2042-02-15: op de vroegste dag zelf nog leeg; een ongeldige peildatum 400', async () => {
    const token = await tara();

    expect(await (await vraag('GET', '/vernietigingslijst?peildatum=2042-02-15', token)).json()).toEqual({
      peildatum: '2042-02-15',
      zaken: [],
    });
    expect((await vraag('GET', '/vernietigingslijst?peildatum=2042-02-30', token)).status).toBe(400);
    expect((await vraag('GET', '/vernietigingslijst?peildatum=morgen', token)).status).toBe(400);
  });

  it('POST akkoord: 200 met de stand akkoord, een oordeel en een auditregel', async () => {
    const antwoord = await vraag('POST', '/vernietigingslijst/M-1/akkoord', await tara());

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ ...M1, stand: 'akkoord' });
    expect(oordelen).toMatchObject([{ gemeente: 'vlietdorp', zaak: 'M-1', oordeel: 'akkoord', door: 'u-tara' }]);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['akkoord op vernietigen']);
  });

  it('GC-182: M-1 uitzonderen zonder reden, zonder einddatum of met 2042-02-14: alle drie 422, elk met een auditregel', async () => {
    const token = await tara();
    const zaak = 'M-1';
    const pad = `/vernietigingslijst/${zaak}/uitzonderen`;

    const zonderReden = await vraag('POST', pad, token, { einddatum: '2043-02-16' });
    const zonderDatum = await vraag('POST', pad, token, { reden: 'Synthetische reden' });
    const verleden = await vraag('POST', pad, token, { reden: 'Synthetische reden', einddatum: '2042-02-14' });

    expect([zonderReden, zonderDatum, verleden].map((a) => String(a.status))).toEqual(['422', '422', '422']);
    expect(await zonderReden.json()).toMatchObject({ reden: 'reden ontbreekt' });
    expect(await zonderDatum.json()).toMatchObject({ reden: 'einddatum ontbreekt' });
    expect(await verleden.json()).toMatchObject({ reden: 'einddatum niet in de toekomst' });
    expect(audit.map((a) => `${a.regel.handeling} ${a.regel.objectId}`)).toEqual(
      Array(3).fill('uitzonderen van vernietigen geweigerd M-1'),
    );
    // M-1 staat nog op de lijst, zonder oordeel.
    expect(oordelen).toEqual([]);
    expect(await (await vraag('GET', '/vernietigingslijst', token)).json()).toMatchObject({ zaken: [M1] });
  });

  it('POST uitzonderen: 200 met de einddatum, een oordeel en een auditregel', async () => {
    const antwoord = await vraag('POST', '/vernietigingslijst/M-1/uitzonderen', await tara(), {
      reden: 'Synthetische reden',
      einddatum: '2043-02-16',
    });

    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual({ zaak: 'M-1', uitgezonderdTotEnMet: '2043-02-16' });
    expect(oordelen).toMatchObject([{ oordeel: 'uitzondering', einddatum: '2043-02-16' }]);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['uitzonderen van vernietigen']);
  });

  it('GET /vernietigingslijst/uitgezonderd: M-1 met de reden en wie het vastlegde, met no-store en één auditregel', async () => {
    const token = await tara();
    const pad = '/vernietigingslijst/uitgezonderd';
    expect(await (await vraag('GET', pad, token)).json()).toEqual({ peildatum: '2042-02-17', zaken: [] });
    uitgezonderd = true;

    const antwoord = await vraag('GET', pad, token);

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toEqual({
      peildatum: '2042-02-17',
      zaken: [
        {
          zaak: 'M-1',
          zaaknummer: '2027-000001',
          laatsteWijziging: '2027-02-15',
          uitgezonderdTotEnMet: '2042-06-30',
          reden: 'Er loopt een klacht',
          door: 'Tara Synthetisch',
          vastgelegdOp: '2042-02-16',
          uitzondering: 7,
        },
      ],
    });
    expect(audit.map((a) => `${a.regel.handeling} ${a.regel.objectId}`)).toEqual(['raadplegen M-1']);
    expect(await (await vraag('GET', `${pad}?peildatum=2042-07-01`, token)).json()).toMatchObject({ zaken: [] });
    expect((await vraag('GET', `${pad}?peildatum=morgen`, token)).status).toBe(400);
  });

  it('POST uitzonderen met vervangt: een andere einddatum; 409 als die uitzondering niet meer geldt, 404 voor een ander team, 422 als de dag niet klopt', async () => {
    const token = await tara();
    uitgezonderd = true;
    const wijzig = (vervangt: unknown, wie = token, einddatum = '2042-04-30') =>
      vraag('POST', '/vernietigingslijst/M-1/uitzonderen', wie, {
        reden: 'De klacht is bijna klaar',
        einddatum,
        vervangt,
      });

    const goed = await wijzig(7);
    expect([goed.status, await goed.json()]).toEqual([200, { zaak: 'M-1', uitgezonderdTotEnMet: '2042-04-30' }]);
    expect(oordelen).toMatchObject([{ oordeel: 'uitzondering', einddatum: '2042-04-30' }]);
    const oud = await wijzig(6);
    expect(oud.status).toBe(409);
    expect(await oud.json()).toMatchObject({ reden: 'uitzondering geldt niet meer' });
    const tim = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['teamleider'], sub: 'u-tim' });
    expect((await wijzig(7, tim)).status).toBe(404);
    expect((await wijzig(7, token, '2042-02-17')).status).toBe(422);
    expect((await wijzig(0)).status).toBe(400);
    expect((await wijzig('7')).status).toBe(400);
    expect(oordelen).toHaveLength(1);
  });

  it('POST uitzonderen met een vormfout: 400 zonder auditregel', async () => {
    const token = await tara();
    const pad = '/vernietigingslijst/M-1/uitzonderen';

    expect((await vraag('POST', pad, token, { reden: 'x', einddatum: '2043-02-30' })).status).toBe(400);
    expect((await vraag('POST', pad, token, { reden: 'x', einddatum: '16-02-2043' })).status).toBe(400);
    expect(
      (await vraag('POST', pad, token, { reden: 'x', einddatum: '2043-02-16', gemeente: 'heuvelstad' })).status,
    ).toBe(400);
    expect((await vraag('POST', '/vernietigingslijst/M_1%3B/akkoord', token)).status).toBe(400);
    expect(audit).toEqual([]);
  });

  it('een teamleider van een ander team: de lijst is leeg; een oordeel is 404 met een auditregel', async () => {
    const tim = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['teamleider'], sub: 'u-tim' });

    expect(await (await vraag('GET', '/vernietigingslijst', tim)).json()).toEqual({
      peildatum: '2042-02-17',
      zaken: [],
    });
    expect((await vraag('POST', '/vernietigingslijst/M-1/akkoord', tim)).status).toBe(404);
    expect(oordelen).toEqual([]);
    expect(audit.map((a) => `${a.regel.actor} ${a.regel.handeling}`)).toEqual([
      'u-tim akkoord op vernietigen geweigerd',
    ]);
  });

  it('dezelfde teamleider met een token van Heuvelstad: alleen Heuvelstad gelezen, lege lijsten en 404', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad', rollen: ['teamleider'], sub: 'u-tara' });

    expect(await (await vraag('GET', '/vernietigingslijst', token)).json()).toEqual({
      peildatum: '2042-02-17',
      zaken: [],
    });
    uitgezonderd = true;
    expect(await (await vraag('GET', '/vernietigingslijst/uitgezonderd', token)).json()).toMatchObject({ zaken: [] });
    expect((await vraag('POST', '/vernietigingslijst/M-1/akkoord', token)).status).toBe(404);
    const uitzondering = { reden: 'Synthetische reden', einddatum: '2043-02-16' };
    expect((await vraag('POST', '/vernietigingslijst/M-1/uitzonderen', token, uitzondering)).status).toBe(404);
    expect(gelezen.every((g) => g === 'heuvelstad')).toBe(true);
    expect(audit.map((a) => a.gemeente)).toEqual(['heuvelstad', 'heuvelstad']);
    expect(oordelen).toEqual([]);
  });

  it.each(ROUTES)('%s %s zonder token: 401, niets gelezen', async (methode, pad) => {
    expect((await vraag(methode, pad)).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it.each(ROUTES)('%s %s met een verlopen of vervalst token: 401, niets gelezen', async (methode, pad) => {
    const verlopen = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: ['teamleider'],
      sub: 'u-tara',
      verlooptOver: '-1m',
    });
    const vervalst = await maakToken(sleutels, {
      realm: 'vlietdorp',
      sleutelVan: 'heuvelstad',
      rollen: ['teamleider'],
      sub: 'u-tara',
    });

    expect((await vraag(methode, pad, verlopen)).status).toBe(401);
    expect((await vraag(methode, pad, vervalst)).status).toBe(401);
    expect(gelezen).toEqual([]);
  });

  it.each(
    ROUTES.flatMap(([methode, pad]) =>
      (['consulent', 'inwoner', 'beheerder', 'besluitvormer'] as const).map((rol) => [methode, pad, rol] as const),
    ),
  )(
    '%s %s als %s (met het interne ID van de teamleider): 403, geen auditregel, niets gelezen',
    async (methode, pad, rol) => {
      const token = await maakToken(sleutels, {
        realm: 'vlietdorp',
        rollen: [rol],
        sub: 'u-tara',
        ...(rol === 'inwoner' ? { bsn: TESTBSN_A } : {}),
      });

      expect((await vraag(methode, pad, token)).status).toBe(403);
      expect(audit).toEqual([]);
      expect(gelezen).toEqual([]);
      expect(oordelen).toEqual([]);
    },
  );
});
