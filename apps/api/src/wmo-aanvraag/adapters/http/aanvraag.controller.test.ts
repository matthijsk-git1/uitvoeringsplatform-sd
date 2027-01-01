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
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { TESTBSN_A, TESTBSN_B } from '../../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../../wmo-melding/application/eigen-zaak-inzien.js';
import {
  AanvraagIntrekken,
  INGETROKKEN_VELDEN,
  INTREKKINGSBRIEF_VELDEN,
} from '../../application/aanvraag-intrekken.js';
import { AanvraagRegistreren } from '../../application/aanvraag-registreren.js';
import { AanvraagDoen } from '../../application/aanvragen.js';
import { AlsnogInstemmen } from '../../application/alsnog-instemmen.js';
import { EIGEN_AANVRAAG_VELDEN, EigenAanvraagInzien } from '../../application/eigen-aanvraag.js';
import { GeheugenAanvraagopslag } from '../../application/geheugen-aanvraagopslag.testhulp.js';
import { AanvraagController } from './aanvraag.controller.js';

// De twee routes van de aanvraag over HTTP (R-025; ADR-0037), met de echte guards en tokencontrole en de aanvraag in
// het geheugen. De negatieve gevallen (security.md): zonder token 401; de verkeerde rol 403 (portaal) of 404 met een
// auditregel (werkplek, ADR-0020); zonder toewijzing 404; een andere gemeente 404. Tegen de echte database en
// Keycloak: aanvraag.integratie.test.ts. Synthetische ID's; M-1 is van P-1 (Kees) en ligt bij u-fatima.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
/** 2027-02-08 om 10:15 Nederlandse tijd. */
const NU = '2027-02-08T09:15:00.000Z';

const opslag = new GeheugenAanvraagopslag();
// De opslag in het geheugen kent geen gemeente; alleen Vlietdorp heeft de melding.
const perGemeente = {
  binnen: <T>(
    gemeente: Parameters<GeheugenAanvraagopslag['binnen']>[0],
    werk: Parameters<GeheugenAanvraagopslag['binnen']>[1],
  ) => {
    if (gemeente === 'vlietdorp') return opslag.binnen(gemeente, werk) as Promise<T>;
    const leeg = new GeheugenAanvraagopslag();
    return leeg.binnen(gemeente, async (o) =>
      werk({ ...o, schrijfAudit: async (r) => void opslag.audit.push({ gemeente, regel: r }) }),
    ) as Promise<T>;
  },
};
const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
const portaal: PortaalLezer = {
  persoonMetBsn: async (g, bsn) => (g === 'vlietdorp' ? personen[bsn] : undefined),
  rollenBij: async (g, melding, persoon) =>
    g !== 'vlietdorp' || melding !== 'M-1' ? [] : persoon === 'P-1' ? ['cliënt'] : ['melder namens'],
  zaak: async () => undefined,
  meldingenAlsCliënt: async () => [],
};
let teller = 0;
const nieuwId = () => String((teller += 1));

@Module({
  controllers: [AanvraagController],
  providers: [
    { provide: AanvraagDoen, useValue: new AanvraagDoen(portaal, perGemeente, () => NU, nieuwId) },
    { provide: AanvraagRegistreren, useValue: new AanvraagRegistreren(perGemeente, () => NU, nieuwId) },
    { provide: AlsnogInstemmen, useValue: new AlsnogInstemmen(portaal, perGemeente, () => NU) },
    { provide: AanvraagIntrekken, useValue: new AanvraagIntrekken(perGemeente, () => NU, nieuwId) },
    { provide: EigenAanvraagInzien, useValue: new EigenAanvraagInzien(portaal, perGemeente, () => NU) },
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
  teller = 0;
  opslag.audit = [];
  opslag.aanvragen = [];
  opslag.berichten = [];
  opslag.beschikkingen = [];
  opslag.verzendingen = [];
  opslag.intrekkingen = [];
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'u-fatima',
      status: 'in behandeling',
      team: 'T-V1',
      eersteVerstrekking: '2027-02-01T09:00:00.000Z',
    },
  ];
  opslag.cliënten = new Map([['M-1', 'P-1']]);
  opslag.instemmingen = new Set(['P-1']);
});

const post = async (pad: string, token: string | undefined, body: unknown = {}) =>
  fetch(`${basis}${pad}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

const inwoner = (bsn: string, realm = 'vlietdorp') =>
  maakToken(sleutels, { realm, rollen: ['inwoner'], sub: 'u-inwoner', bsn });
const medewerker = (sub: string, rollen: string[], realm = 'vlietdorp') => maakToken(sleutels, { realm, rollen, sub });
const handelingen = () => opslag.audit.map((a) => `${a.gemeente}: ${a.regel.handeling} ${a.regel.objectId}`);

const AANVRAAG = { voorziening: 'hulp-bij-het-huishouden' };
const REGISTRATIE = { voorziening: 'begeleiding', weg: 'post', dagVanOntvangst: '2027-02-05' };

describe('POST /portaal/meldingen/:id/aanvraag (R-025)', () => {
  const pad = '/portaal/meldingen/M-1/aanvraag';

  it('de cliënt: 201 met de ontvangstbevestiging, no-store, een auditregel en een bericht', async () => {
    const antwoord = await post(pad, await inwoner(TESTBSN_A), AANVRAAG);

    expect(antwoord.status).toBe(201);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toMatchObject({
      id: 'A-1',
      melding: 'M-1',
      bevestiging: { regel: 'R-025', aanvraagdatum: '2027-02-08', weg: 'portaal' },
    });
    expect(handelingen()).toEqual(['vlietdorp: aanvragen A-1']);
    expect(opslag.berichten).toHaveLength(1);
  });

  it('met instemmingPortaal true zonder eerdere instemming: 201, de instemming en het bericht (besluit 9)', async () => {
    opslag.instemmingen = new Set();

    const antwoord = await post(pad, await inwoner(TESTBSN_A), { ...AANVRAAG, instemmingPortaal: true });

    expect(antwoord.status).toBe(201);
    expect([...opslag.instemmingen]).toEqual(['P-1']);
    expect(opslag.berichten).toHaveLength(1);
    expect(handelingen()).toEqual(['vlietdorp: aanvragen A-1']);
  });

  it('instemmingPortaal die geen ja of nee is: 400, geen aanvraag', async () => {
    const antwoord = await post(pad, await inwoner(TESTBSN_A), { ...AANVRAAG, instemmingPortaal: 'ja' });

    expect(antwoord.status).toBe(400);
    expect(opslag.aanvragen).toEqual([]);
  });

  it('een tweede keer: 409, geen tweede aanvraag, een auditregel van de weigering', async () => {
    const token = await inwoner(TESTBSN_A);
    await post(pad, token, AANVRAAG);

    const antwoord = await post(pad, token, AANVRAAG);

    expect(antwoord.status).toBe(409);
    expect(opslag.aanvragen).toHaveLength(1);
    expect(handelingen()).toEqual(['vlietdorp: aanvragen A-1', 'vlietdorp: aanvragen geweigerd A-1']);
  });

  it('nog geen verslag en de termijn loopt nog: 422 met de reden, geen aanvraag', async () => {
    opslag.meldingen = opslag.meldingen.map((m) => ({ ...m, eersteVerstrekking: null }));

    const antwoord = await post(pad, await inwoner(TESTBSN_A), AANVRAAG);

    expect(antwoord.status).toBe(422);
    expect(await antwoord.json()).toMatchObject({ statusCode: 422, reden: 'aanvragen nog niet mogelijk' });
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: aanvragen geweigerd M-1']);
  });

  it('een onbekende voorziening: 422 met een auditregel', async () => {
    const antwoord = await post(pad, await inwoner(TESTBSN_A), { voorziening: 'iets-anders' });

    expect(antwoord.status).toBe(422);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: aanvragen geweigerd M-1']);
  });

  it('wie namens de cliënt meldde, is niet de cliënt: 404 met een auditregel', async () => {
    const antwoord = await post(pad, await inwoner(TESTBSN_B), AANVRAAG);

    expect(antwoord.status).toBe(404);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: aanvragen geweigerd M-1']);
  });

  it('een inwoner van een andere gemeente met hetzelfde BSN: 404, niets in Vlietdorp', async () => {
    const antwoord = await post(pad, await inwoner(TESTBSN_A, 'heuvelstad'), AANVRAAG);

    expect(antwoord.status).toBe(404);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['heuvelstad: aanvragen geweigerd M-1']);
  });

  it('een consulent: 403 zonder auditregel', async () => {
    const antwoord = await post(pad, await medewerker('u-fatima', ['consulent']), AANVRAAG);

    expect(antwoord.status).toBe(403);
    expect(handelingen()).toEqual([]);
  });

  it('zonder token: 401 zonder auditregel', async () => {
    expect((await post(pad, undefined, AANVRAAG)).status).toBe(401);
    expect(handelingen()).toEqual([]);
  });

  it('een onbekend veld of een ongeldig ID: 400 zonder auditregel', async () => {
    const token = await inwoner(TESTBSN_A);

    expect((await post(pad, token, { ...AANVRAAG, aanvraagdatum: '2027-01-01' })).status).toBe(400);
    expect((await post('/portaal/meldingen/M%201/aanvraag', token, AANVRAAG)).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});

describe('POST /meldingen/:id/aanvraag (R-025, registreren door de consulent)', () => {
  const pad = '/meldingen/M-1/aanvraag';

  it('de consulent van de melding: 201, de aanvraagdatum is de dag van ontvangst', async () => {
    const antwoord = await post(pad, await medewerker('u-fatima', ['consulent']), REGISTRATIE);

    expect(antwoord.status).toBe(201);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(await antwoord.json()).toMatchObject({
      id: 'A-1',
      bevestiging: { aanvraagdatum: '2027-02-05', weg: 'post' },
    });
    expect(handelingen()).toEqual(['vlietdorp: aanvraag registreren A-1']);
  });

  it('een tweede registratie: 409', async () => {
    const token = await medewerker('u-fatima', ['consulent']);
    await post(pad, token, REGISTRATIE);

    expect((await post(pad, token, REGISTRATIE)).status).toBe(409);
    expect(opslag.aanvragen).toHaveLength(1);
  });

  it('een dag van ontvangst in de toekomst: 422 met een auditregel', async () => {
    const antwoord = await post(pad, await medewerker('u-fatima', ['consulent']), {
      ...REGISTRATIE,
      dagVanOntvangst: '2027-02-09',
    });

    expect(antwoord.status).toBe(422);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: aanvraag registreren geweigerd M-1']);
  });

  it('een consulent zonder toewijzing: 404 met een auditregel', async () => {
    const antwoord = await post(pad, await medewerker('u-daan', ['consulent']), REGISTRATIE);

    expect(antwoord.status).toBe(404);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: aanvraag registreren geweigerd M-1']);
  });

  it('de verkeerde rol (teamleider, toetser en besluitvormer): 404 met een auditregel', async () => {
    const antwoord = await post(
      pad,
      await medewerker('u-fatima', ['teamleider', 'toetser', 'besluitvormer']),
      REGISTRATIE,
    );

    expect(antwoord.status).toBe(404);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['vlietdorp: aanvraag registreren geweigerd M-1']);
  });

  it('een consulent van een andere gemeente met hetzelfde ID: 404, niets in Vlietdorp', async () => {
    const antwoord = await post(pad, await medewerker('u-fatima', ['consulent'], 'heuvelstad'), REGISTRATIE);

    expect(antwoord.status).toBe(404);
    expect(opslag.aanvragen).toEqual([]);
    expect(handelingen()).toEqual(['heuvelstad: aanvraag registreren geweigerd M-1']);
  });

  it('een inwoner: 403 zonder auditregel', async () => {
    expect((await post(pad, await inwoner(TESTBSN_A), REGISTRATIE)).status).toBe(403);
    expect(handelingen()).toEqual([]);
  });

  it('zonder token: 401 zonder auditregel', async () => {
    expect((await post(pad, undefined, REGISTRATIE)).status).toBe(401);
    expect(handelingen()).toEqual([]);
  });

  it('een onbekend veld: 400 zonder auditregel', async () => {
    const token = await medewerker('u-fatima', ['consulent']);

    expect((await post(pad, token, { ...REGISTRATIE, aanvraagdatum: '2027-01-01' })).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});

describe('POST /meldingen/:id/aanvraag/intrekking en de brief (R-048)', () => {
  const pad = '/meldingen/M-1/aanvraag/intrekking';
  const INTREKKING = { dag: '2027-02-08', weg: 'telefoon' };
  const fatima = () => medewerker('u-fatima', ['consulent']);
  beforeEach(async () => {
    await post('/portaal/meldingen/M-1/aanvraag', await inwoner(TESTBSN_A), AANVRAAG);
    opslag.audit = [];
    opslag.berichten = [];
  });

  it('de consulent van de melding: 201 met de vaste velden, no-store; een tweede keer 409 met de reden', async () => {
    const antwoord = await post(pad, await fatima(), INTREKKING);
    expect(antwoord.status).toBe(201);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    const lichaam = (await antwoord.json()) as object;
    expect(lichaam).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      ingetrokkenOp: '2027-02-08',
      weg: 'telefoon',
      kanaal: 'portaal',
    });
    expect(Object.keys(lichaam).sort()).toEqual([...INGETROKKEN_VELDEN].sort());

    const nogEens = await post(pad, await fatima(), INTREKKING);
    expect(nogEens.status).toBe(409);
    expect(await nogEens.json()).toMatchObject({ reden: 'ingetrokken' });
    expect(handelingen()).toEqual(['vlietdorp: aanvraag intrekken A-1', 'vlietdorp: aanvraag intrekken geweigerd A-1']);
  });

  it('de brief: 200 met de vaste velden als er geen bericht in het portaal is; anders 409', async () => {
    expect((await post(`${pad}/brief`, await fatima())).status).toBe(409);
    opslag.instemmingen = new Set();
    await post(pad, await fatima(), INTREKKING);

    const antwoord = await post(`${pad}/brief`, await fatima());
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys((await antwoord.json()) as object).sort()).toEqual([...INTREKKINGSBRIEF_VELDEN].sort());
  });

  it('een dag in de toekomst en een onbekende manier: 422 met de reden, niets vastgelegd', async () => {
    const toekomst = await post(pad, await fatima(), { ...INTREKKING, dag: '2027-02-09' });
    expect(toekomst.status).toBe(422);
    expect(await toekomst.json()).toMatchObject({ reden: 'dag van intrekken in de toekomst' });
    expect((await post(pad, await fatima(), { ...INTREKKING, weg: 'sms' })).status).toBe(422);
    expect(opslag.intrekkingen).toEqual([]);
  });

  it('zonder toewijzing, met een andere rol of uit een andere gemeente: 404 met een auditregel', async () => {
    for (const p of [pad, `${pad}/brief`]) {
      const lichaam = p === pad ? INTREKKING : {};
      expect((await post(p, await medewerker('u-daan', ['consulent']), lichaam)).status).toBe(404);
      expect((await post(p, await medewerker('u-fatima', ['besluitvormer']), lichaam)).status).toBe(404);
      expect((await post(p, await medewerker('u-fatima', ['consulent'], 'heuvelstad'), lichaam)).status).toBe(404);
    }
    const geweigerd = (h: string) => [`vlietdorp: ${h} M-1`, `vlietdorp: ${h} M-1`, `heuvelstad: ${h} M-1`];
    expect(handelingen()).toEqual([
      ...geweigerd('aanvraag intrekken geweigerd'),
      ...geweigerd('brief openen geweigerd'),
    ]);
    expect(opslag.intrekkingen).toEqual([]);
  });

  it('de cliënt zelf: 403; zonder token: 401; een onbekend veld of ongeldig ID: 400; alle zonder auditregel', async () => {
    for (const p of [pad, `${pad}/brief`]) {
      expect((await post(p, await inwoner(TESTBSN_A), INTREKKING)).status).toBe(403);
      expect((await post(p, undefined, INTREKKING)).status).toBe(401);
    }
    expect((await post(pad, await fatima(), { ...INTREKKING, reden: 'verhuisd' })).status).toBe(400);
    expect((await post('/meldingen/M%201/aanvraag/intrekking', await fatima(), INTREKKING)).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});

describe('POST /portaal/meldingen/:id/aanvraag/instemming (R-025)', () => {
  const pad = '/portaal/meldingen/M-1/aanvraag/instemming';
  beforeEach(async () => {
    opslag.instemmingen = new Set();
    await post('/portaal/meldingen/M-1/aanvraag', await inwoner(TESTBSN_A), AANVRAAG);
    opslag.audit = [];
  });

  it('de cliënt: 204 zonder inhoud; een tweede keer 409 met de reden', async () => {
    const antwoord = await post(pad, await inwoner(TESTBSN_A));
    expect(antwoord.status).toBe(204);
    expect(await antwoord.text()).toBe('');
    expect(opslag.instemmingen).toEqual(new Set(['P-1']));

    const nogEens = await post(pad, await inwoner(TESTBSN_A));
    expect(nogEens.status).toBe(409);
    expect(await nogEens.json()).toMatchObject({ reden: 'al ingestemd' });
  });

  it('wie namens de cliënt meldde en een andere gemeente: 404 met een auditregel', async () => {
    expect((await post(pad, await inwoner(TESTBSN_B))).status).toBe(404);
    expect((await post(pad, await inwoner(TESTBSN_A, 'heuvelstad'))).status).toBe(404);
    expect(handelingen()).toEqual([
      'vlietdorp: instemmen met het portaal geweigerd M-1',
      'heuvelstad: instemmen met het portaal geweigerd M-1',
    ]);
    expect(opslag.instemmingen).toEqual(new Set());
  });

  it('een consulent: 403; zonder token: 401; een ongeldig ID: 400; alle zonder auditregel', async () => {
    expect((await post(pad, await medewerker('u-fatima', ['consulent']))).status).toBe(403);
    expect((await post(pad, undefined)).status).toBe(401);
    expect((await post('/portaal/meldingen/M%201/aanvraag/instemming', await inwoner(TESTBSN_A))).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});

describe('GET /portaal/meldingen/:id/aanvraag (R-025, R-030)', () => {
  const pad = '/portaal/meldingen/M-1/aanvraag';
  const get = async (p: string, token: string | undefined) =>
    fetch(`${basis}${p}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('de cliënt zonder aanvraag: de lijst met voorzieningen en de instemming; no-store; een auditregel', async () => {
    const antwoord = await get(pad, await inwoner(TESTBSN_A));

    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get('cache-control')).toBe('no-store');
    const lichaam = (await antwoord.json()) as Record<string, unknown>;
    expect(lichaam).toEqual({
      aanvraag: null,
      voorzieningen: [
        { id: 'begeleiding', naam: 'begeleiding' },
        { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      ],
      instemmingPortaal: true,
      kanNogInstemmen: false,
      einde: null,
    });
    expect(Object.keys(lichaam).sort()).toEqual([...EIGEN_AANVRAAG_VELDEN.antwoord].sort());
    expect(
      opslag.audit.map((a) => `${a.regel.actor} ${a.regel.handeling} ${a.regel.objecttype} ${a.regel.doel}`),
    ).toEqual(['P-1 raadplegen melding eigen zaak volgen']);
  });

  it('na het aanvragen: wat is aangevraagd en de uiterste beslisdatum; na het bekendmaken ook het besluit', async () => {
    await post(pad, await inwoner(TESTBSN_A), AANVRAAG);

    const eerst = (await (await get(pad, await inwoner(TESTBSN_A))).json()) as { aanvraag: Record<string, unknown> };
    expect(eerst.aanvraag).toEqual({
      id: 'A-1',
      aanvraagdatum: '2027-02-08',
      voorziening: { naam: 'hulp bij het huishouden' },
      beslistermijn: {
        einddatum: '2027-02-22',
        staatStil: false,
        uitleg:
          'De gemeente beslist uiterlijk op 22 februari 2027: twee weken na de aanvraag van 8 februari 2027 (Wmo 2015, art. 2.3.5 lid 2).',
      },
      besluit: null,
      intrekking: null,
    });
    expect(Object.keys(eerst.aanvraag).sort()).toEqual([...EIGEN_AANVRAAG_VELDEN.aanvraag].sort());

    const besluit = async () =>
      ((await (await get(pad, await inwoner(TESTBSN_A))).json()) as { aanvraag: { besluit: object | null } }).aanvraag
        .besluit;
    const dagtekening = kalenderdatum('2027-02-15');
    const beschikking = { aanvraag: 'A-1', dagtekening } as (typeof opslag.beschikkingen)[number];
    opslag.beschikkingen = [{ ...beschikking, kanaal: 'portaal' }];
    const viaHetPortaal = await besluit();
    expect(viaHetPortaal).toEqual({ dagtekening: '2027-02-15', bekendgemaaktOp: '2027-02-15', kanaal: 'portaal' });
    expect(Object.keys(viaHetPortaal ?? {}).sort()).toEqual([...EIGEN_AANVRAAG_VELDEN.besluit].sort());

    // Per post (R-030): tot de brief op de post ging, is er voor de cliënt nog geen besluit.
    opslag.beschikkingen = [{ ...beschikking, kanaal: 'post' }];
    expect(await besluit()).toBeNull();
    opslag.verzendingen = [
      { aanvraag: 'A-1', verzondenOp: kalenderdatum('2027-02-17'), door: 'u-fatima', op: '2027-02-17T10:00:00.000Z' },
    ];
    expect(await besluit()).toEqual({ dagtekening: '2027-02-15', bekendgemaaktOp: '2027-02-17', kanaal: 'post' });
  });

  it('zonder instemming met het portaal: instemmingPortaal is false', async () => {
    opslag.instemmingen = new Set();

    expect(await (await get(pad, await inwoner(TESTBSN_A))).json()).toMatchObject({ instemmingPortaal: false });
  });

  it('wie namens de cliënt meldde, is niet de cliënt: 404 met een auditregel', async () => {
    const antwoord = await get(pad, await inwoner(TESTBSN_B));

    expect(antwoord.status).toBe(404);
    expect(handelingen()).toEqual(['vlietdorp: raadplegen geweigerd M-1']);
  });

  it('een inwoner van een andere gemeente met hetzelfde BSN: 404, de auditregel in die gemeente', async () => {
    const antwoord = await get(pad, await inwoner(TESTBSN_A, 'heuvelstad'));

    expect(antwoord.status).toBe(404);
    expect(handelingen()).toEqual(['heuvelstad: raadplegen geweigerd M-1']);
  });

  it('een consulent: 403; zonder token: 401; een ongeldig ID: 400; alle zonder auditregel', async () => {
    expect((await get(pad, await medewerker('u-fatima', ['consulent']))).status).toBe(403);
    expect((await get(pad, undefined)).status).toBe(401);
    expect((await get('/portaal/meldingen/M%201/aanvraag', await inwoner(TESTBSN_A))).status).toBe(400);
    expect(handelingen()).toEqual([]);
  });
});
