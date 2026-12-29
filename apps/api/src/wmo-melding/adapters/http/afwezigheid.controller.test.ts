import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { startTestApi, type TestApi, type Testgemeente } from '../../../testhulp/api.testhulp.js';
import { type Afwezigheidtransacties, AfwezigheidBijhouden } from '../../application/afwezigheid-bijhouden.js';
import { GeheugenAfwezigheid } from '../../application/geheugen-afwezigheidopslag.testhulp.js';
import { GeheugenVerdeelopslag } from '../../application/geheugen-verdeelopslag.testhulp.js';
import { AfwezigheidController } from './afwezigheid.controller.js';

// De routes van de afwezigheid over HTTP (R-009, AUD-069; #624), met een opslag in het geheugen per gemeente. Zonder de rol teamleider 403
// zonder auditregel; geen teamleider van dit team, of een andere gemeente, 404 met één auditregel. Synthetische ID's.
const PAD = '/teams/T-V1/afwezigheid';
const C15 = { medewerker: 'C-15', van: '2026-11-16' };
/** Elke route, voor de periode AF-1 die er al staat. */
const ROUTES: [string, string, unknown?][] = [
  ['GET', PAD],
  ['POST', PAD, { medewerker: 'C-20', van: '2026-11-16' }],
  ['POST', `${PAD}/AF-1/einddatum`, { totEnMet: '2026-11-30' }],
  ['POST', `${PAD}/AF-1/verwijderen`],
];

let verdeel: Record<Testgemeente, GeheugenVerdeelopslag>;
let opslag: Record<Testgemeente, GeheugenAfwezigheid>;
const transacties: Afwezigheidtransacties = {
  binnen: (gemeente, werk) => opslag[gemeente as string as Testgemeente].binnen(gemeente, werk),
};
let api: TestApi;
let tara: string;

beforeAll(async () => {
  api = await startTestApi({
    controllers: [AfwezigheidController],
    providers: [
      {
        provide: AfwezigheidBijhouden,
        useValue: new AfwezigheidBijhouden(transacties, () => kalenderdatum('2026-11-16')),
      },
    ],
  });
  tara = await api.token('u-tara', ['teamleider']);
});
afterAll(async () => {
  await api?.sluit();
});

beforeEach(async () => {
  verdeel = { vlietdorp: new GeheugenVerdeelopslag(), heuvelstad: new GeheugenVerdeelopslag() };
  verdeel.vlietdorp.teamleden = [
    { team: 'T-V1', medewerker: 'u-tara', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'u-tim', rol: 'teamleider' },
  ];
  opslag = {
    vlietdorp: new GeheugenAfwezigheid(verdeel.vlietdorp),
    heuvelstad: new GeheugenAfwezigheid(verdeel.heuvelstad),
  };
});

const legVast = async () => {
  expect((await api.vraag('POST', PAD, tara, C15)).status).toBe(201);
  verdeel.vlietdorp.audit = [];
};
const audit = (gemeente: Testgemeente = 'vlietdorp') =>
  verdeel[gemeente].audit.map(({ gemeente: g, regel: r }) => [g, r.actor, r.handeling, r.objecttype, r.objectId]);

describe('de teamleider van het team', () => {
  it('legt vast, ziet, wijzigt en verwijdert, elk met één auditregel en zonder iets in een cache', async () => {
    const af1 = { id: 'AF-1', ...C15, totEnMet: null };
    expect(await api.vraag('POST', PAD, tara, C15)).toMatchObject({ status: 201, body: af1 });
    const lijst = await api.vraag('GET', PAD, tara);
    expect(lijst).toMatchObject({ status: 200, body: { team: 'T-V1', afwezigheden: [af1] } });
    expect(lijst.kop.get('cache-control')).toBe('no-store');
    expect(await api.vraag('POST', `${PAD}/AF-1/einddatum`, tara, { totEnMet: '2026-11-30' })).toMatchObject({
      status: 200,
      body: { ...af1, totEnMet: '2026-11-30' },
    });
    expect(await api.vraag('POST', `${PAD}/AF-1/verwijderen`, tara)).toMatchObject({
      status: 200,
      body: { id: 'AF-1' },
    });

    expect(opslag.vlietdorp.perioden).toEqual([]);
    expect(audit()).toEqual([
      ['vlietdorp', 'u-tara', 'afwezigheid vastleggen', 'medewerker', 'C-15'],
      ['vlietdorp', 'u-tara', 'afwezigheid raadplegen', 'team', 'T-V1'],
      ['vlietdorp', 'u-tara', 'afwezigheid wijzigen', 'medewerker', 'C-15'],
      ['vlietdorp', 'u-tara', 'afwezigheid verwijderen', 'medewerker', 'C-15'],
    ]);
  });

  it('een fout in de inhoud: 422 met de reden en één auditregel op het team', async () => {
    expect(await api.vraag('POST', PAD, tara, { van: '2026-11-16' })).toMatchObject({
      status: 422,
      body: { reden: 'medewerker ontbreekt' },
    });
    expect(audit()).toEqual([['vlietdorp', 'u-tara', 'afwezigheid vastleggen geweigerd', 'team', 'T-V1']]);
  });

  it.each([
    // Waarom iemand afwezig is, mag nergens terechtkomen (R-009).
    ['een reden bij het vastleggen', PAD, { ...C15, reden: 'synthetische reden' }],
    ['een reden bij de einddatum', `${PAD}/AF-1/einddatum`, { totEnMet: null, reden: 'synthetische reden' }],
    ['geen einddatum genoemd', `${PAD}/AF-1/einddatum`, {}],
    ['een team-ID van de verkeerde vorm', '/teams/T%201/afwezigheid', C15],
    ['een ID van de verkeerde vorm', `${PAD}/AF%201/verwijderen`, undefined],
  ])('%s: 400, geen auditregel, niets gewijzigd', async (_omschrijving, pad, body) => {
    await legVast();
    const antwoord = await api.vraag('POST', pad, tara, body);

    expect(antwoord.status).toBe(400);
    expect(JSON.stringify(antwoord.body)).not.toContain('synthetische reden');
    expect(audit()).toEqual([]);
    expect(opslag.vlietdorp.perioden).toEqual([{ id: 'AF-1', ...C15, totEnMet: null }]);
  });
});

describe('wie er niet bij mag', () => {
  it.each(ROUTES)('%s %s zonder token: 401', async (methode, pad, body) => {
    expect((await api.vraag(methode, pad, undefined, body)).status).toBe(401);
    expect(audit()).toEqual([]);
  });

  it.each(ROUTES)('%s %s voor een andere rol, ook met het ID van de teamleider: 403', async (methode, pad, body) => {
    await legVast();
    for (const rol of ['inwoner', 'consulent', 'jeugdteamleider', 'inkomensteamleider', 'beheerder']) {
      expect([rol, (await api.vraag(methode, pad, await api.token('u-tara', [rol]), body)).status]).toEqual([rol, 403]);
    }
    expect(audit()).toEqual([]);
    expect(opslag.vlietdorp.perioden).toHaveLength(1);
  });

  it.each(ROUTES)(
    '%s %s voor een teamleider van een ander team: 404 zoals een onbekend team',
    async (methode, pad, body) => {
      await legVast();
      const tim = await api.token('u-tim', ['teamleider']);
      const bestaat = await api.vraag(methode, pad, tim, body);
      const bestaatNiet = await api.vraag(methode, pad.replace('T-V1', 'T-V9'), tim, body);

      expect(bestaat.status).toBe(404);
      expect(bestaat.body).toEqual(bestaatNiet.body);
      expect(audit().map(([, actor, handeling, , id]) => [actor, handeling?.endsWith(' geweigerd'), id])).toEqual([
        ['u-tim', true, 'T-V1'],
        ['u-tim', true, 'T-V9'],
      ]);
      expect(opslag.vlietdorp.perioden).toEqual([{ id: 'AF-1', ...C15, totEnMet: null }]);
    },
  );

  it.each(ROUTES)(
    '%s %s met hetzelfde ID uit een andere gemeente: 404, en niets in Vlietdorp',
    async (methode, pad, body) => {
      await legVast();
      const elders = await api.token('u-tara', ['teamleider'], 'heuvelstad');

      expect((await api.vraag(methode, pad, elders, body)).status).toBe(404);
      expect(audit()).toEqual([]);
      expect(audit('heuvelstad')).toMatchObject([
        ['heuvelstad', 'u-tara', expect.stringMatching(/ geweigerd$/), 'team', 'T-V1'],
      ]);
      expect(opslag.vlietdorp.perioden).toEqual([{ id: 'AF-1', ...C15, totEnMet: null }]);
    },
  );
});
