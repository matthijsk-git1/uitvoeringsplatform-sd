import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../../audit/audittrail.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { startTestApi, type TestApi, type Testgemeente } from '../../../testhulp/api.testhulp.js';
import { type AfgerondeZaak, AfgerondBekijken } from '../../application/afgerond-bekijken.js';
import { Bewaringlezer } from '../../application/bewaring.js';
import { GeheugenVerdeelopslag } from '../../application/geheugen-verdeelopslag.testhulp.js';
import { MeldingAanAnderTeam } from '../../application/melding-aan-ander-team.js';
import { MeldingHerverdelen } from '../../application/melding-herverdelen.js';
import { MeldingInzien } from '../../application/melding-inzien.js';
import { MeldingOppakken } from '../../application/melding-oppakken.js';
import { TeamwerkvoorraadBekijken } from '../../application/teamwerkvoorraad-bekijken.js';
import type { Verdeeltransacties } from '../../application/verdeelopslag.js';
import { WerkOverdragen } from '../../application/werk-overdragen.js';
import { WerkvoorraadBekijken } from '../../application/werkvoorraad-bekijken.js';
import { WerkvoorraadController } from './werkvoorraad.controller.js';

// Herverdelen, naar een ander team (AUD-017; #624), overdragen en de eigen afgeronde zaken over HTTP, met een opslag in het geheugen per
// gemeente. De andere routes van deze controller staan in werkvoorraad.integratie.test.ts en teamwerkvoorraad.integratie.test.ts.
const NU = '2026-11-16T09:00:00.000Z';
const OP_M1: [string, unknown, string][] = [
  ['/meldingen/M-1/herverdelen', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' }, 'herverdelen'],
  [
    '/meldingen/M-1/ander-team',
    { van: 'C-15', naar: 'T-V2', reden: 'anders', toelichting: 'x' },
    'aan ander team overdragen',
  ],
];
const OVERDRAGEN = '/teams/T-V1/overdragen';
const WERK = { van: 'C-15', naar: 'C-20', reden: 'afwezig' };

let opslag: Record<Testgemeente, GeheugenVerdeelopslag>;
const transacties: Verdeeltransacties = {
  binnen: (gemeente, werk) => opslag[gemeente as string as Testgemeente].binnen(gemeente, werk),
};
const gezien: [string, AuditRegel][] = [];
const M7 = {
  id: 'M-7',
  zaaknummer: '2026-000007',
  meldingsdatum: kalenderdatum('2026-09-01'),
  afgerondOp: kalenderdatum('2026-11-02'),
  wijze: 'besluit bekendgemaakt',
} as const satisfies AfgerondeZaak;
const afgerond = new AfgerondBekijken(
  { afgerondeVan: async (gemeente, consulent) => (`${gemeente} ${consulent}` === 'vlietdorp C-15' ? [M7] : []) },
  { schrijf: async (gemeente, regel) => void gezien.push([gemeente, regel]) },
  () => kalenderdatum('2026-11-16'),
);

let api: TestApi;
let tara: string;

beforeAll(async () => {
  const nu = () => NU;
  api = await startTestApi({
    controllers: [WerkvoorraadController],
    providers: [
      { provide: MeldingHerverdelen, useValue: new MeldingHerverdelen(transacties, nu) },
      { provide: MeldingAanAnderTeam, useValue: new MeldingAanAnderTeam(transacties, nu) },
      { provide: WerkOverdragen, useValue: new WerkOverdragen(transacties, nu) },
      { provide: AfgerondBekijken, useValue: afgerond },
      ...[WerkvoorraadBekijken, MeldingInzien, MeldingOppakken, TeamwerkvoorraadBekijken, Bewaringlezer].map(
        (provide) => ({ provide, useValue: {} }),
      ),
    ],
  });
  tara = await api.token('TL-1', ['teamleider']);
});
afterAll(async () => {
  await api?.sluit();
});

beforeEach(() => {
  gezien.length = 0;
  opslag = { vlietdorp: new GeheugenVerdeelopslag(), heuvelstad: new GeheugenVerdeelopslag() };
  const v = opslag.vlietdorp;
  v.meldingen = [
    {
      id: 'M-1',
      meldingsdatum: '2026-11-02',
      team: 'T-V1',
      wijkcode: null,
      toegewezenAan: 'C-15',
      status: 'in behandeling',
    },
  ];
  v.teams = [
    { id: 'T-V1', naam: 'Team Noord', domein: 'wmo' },
    { id: 'T-V2', naam: 'Team Zuid', domein: 'wmo' },
    { id: 'T-J1', naam: 'Team Jeugd', domein: 'jeugd' },
  ];
  v.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'TL-2', rol: 'teamleider' },
  ];
});

const ligtBij = () => opslag.vlietdorp.meldingen.map((m) => [m.team, m.toegewezenAan]);
const audit = (gemeente: Testgemeente = 'vlietdorp') =>
  opslag[gemeente].audit.map(({ gemeente: g, regel: r }) => [g, r.actor, r.handeling, r.objectId]);

describe('de teamleider van het team', () => {
  it('herverdeelt, draagt over en geeft door aan een ander team, elk met een auditregel; daarna is de melding weg', async () => {
    expect(await api.vraag('POST', '/meldingen/M-1/herverdelen', tara, OP_M1[0]?.[1])).toMatchObject({ status: 200 });
    expect(ligtBij()).toEqual([['T-V1', 'C-20']]);
    expect(await api.vraag('POST', OVERDRAGEN, tara, { ...WERK, van: 'C-20', naar: 'C-15' })).toMatchObject({
      status: 200,
    });
    expect(ligtBij()).toEqual([['T-V1', 'C-15']]);
    const doorgegeven = await api.vraag('POST', '/meldingen/M-1/ander-team', tara, OP_M1[1]?.[1]);
    expect(doorgegeven).toMatchObject({ status: 200, body: { melding: 'M-1', team: 'T-V2' } });
    expect(doorgegeven.kop.get('cache-control')).toBe('no-store');
    expect(ligtBij()).toEqual([['T-V2', null]]);
    // Wie doorgaf, kan er niet meer bij.
    expect((await api.vraag('POST', '/meldingen/M-1/ander-team', tara, OP_M1[1]?.[1])).status).toBe(404);
    expect(audit().at(-2)).toEqual(['vlietdorp', 'TL-1', 'aan ander team overdragen', 'M-1']);
    expect(audit().at(-1)).toEqual(['vlietdorp', 'TL-1', 'aan ander team overdragen geweigerd', 'M-1']);
  });

  it.each([
    ['een team van een ander domein', { naar: 'T-J1' }, 404, undefined],
    ['een onbekend team', { naar: 'T-V9' }, 404, undefined],
    ['zonder team', { naar: '' }, 422, 'team ontbreekt'],
    ['de melding ligt intussen bij een ander', { van: 'C-20' }, 409, 'toewijzing veranderd'],
    ['een onbekend veld', { gemeente: 'heuvelstad' }, 400, undefined],
  ])('naar een ander team, %s: %3$i en niets gewijzigd', async (_omschrijving, over, status, reden) => {
    const antwoord = await api.vraag('POST', '/meldingen/M-1/ander-team', tara, {
      ...(OP_M1[1]?.[1] as object),
      ...over,
    });

    expect([antwoord.status, (antwoord.body as { reden?: string }).reden]).toEqual([status, reden]);
    expect(ligtBij()).toEqual([['T-V1', 'C-15']]);
    expect(audit()).toHaveLength(status === 400 ? 0 : 1);
  });
});

describe('wie er niet bij mag', () => {
  it.each(OP_M1)('POST %s: zonder token 401, een inwoner 403, zonder auditregel', async (pad, body) => {
    expect((await api.vraag('POST', pad, undefined, body)).status).toBe(401);
    expect((await api.vraag('POST', pad, await api.token('u-kees', ['inwoner']), body)).status).toBe(403);
    expect(audit()).toEqual([]);
  });

  it.each(OP_M1)(
    'POST %s: een andere rol, een ander team en een andere gemeente krijgen "bestaat niet"',
    async (pad, body, handeling) => {
      for (const [sub, rol, gemeente] of [
        ['C-15', 'consulent', 'vlietdorp'],
        ['TL-1', 'consulent', 'vlietdorp'],
        ['TL-1', 'jeugdteamleider', 'vlietdorp'],
        ['TL-2', 'teamleider', 'vlietdorp'],
        ['TL-1', 'teamleider', 'heuvelstad'],
      ] as const) {
        opslag[gemeente].audit = [];
        const wie = await api.token(sub, [rol], gemeente);
        const bestaat = await api.vraag('POST', pad, wie, body);
        const bestaatNiet = await api.vraag('POST', pad.replace('M-1', 'M-9'), wie, body);

        expect([sub, rol, gemeente, bestaat.status]).toEqual([sub, rol, gemeente, 404]);
        expect(bestaat.body).toEqual(bestaatNiet.body);
        expect(audit(gemeente)).toEqual(['M-1', 'M-9'].map((id) => [gemeente, sub, `${handeling} geweigerd`, id]));
      }
      expect(ligtBij()).toEqual([['T-V1', 'C-15']]);
      expect(opslag.vlietdorp.toewijzingen).toEqual([]);
    },
  );

  it('overdragen: zonder de rol 403; een ander team of een andere gemeente 404 met een auditregel', async () => {
    expect((await api.vraag('POST', OVERDRAGEN, undefined, WERK)).status).toBe(401);
    for (const rol of ['consulent', 'jeugdteamleider', 'inwoner']) {
      expect((await api.vraag('POST', OVERDRAGEN, await api.token('TL-1', [rol]), WERK)).status).toBe(403);
    }
    expect(audit()).toEqual([]);
    expect((await api.vraag('POST', OVERDRAGEN, await api.token('TL-2', ['teamleider']), WERK)).status).toBe(404);
    const elders = await api.token('TL-1', ['teamleider'], 'heuvelstad');
    expect((await api.vraag('POST', OVERDRAGEN, elders, WERK)).status).toBe(404);
    expect([audit(), audit('heuvelstad')]).toEqual([
      [['vlietdorp', 'TL-2', 'overdragen geweigerd', 'T-V1']],
      [['heuvelstad', 'TL-1', 'overdragen geweigerd', 'T-V1']],
    ]);
    expect(ligtBij()).toEqual([['T-V1', 'C-15']]);
  });
});

describe('GET /werkvoorraad/afgerond (R-004)', () => {
  const PAD = '/werkvoorraad/afgerond';

  it('de consulent ziet de eigen zaken met een auditregel per zaak; in een andere gemeente niets', async () => {
    const antwoord = await api.vraag('GET', PAD, await api.token('C-15', ['consulent']));
    expect(antwoord).toMatchObject({ status: 200, body: { peildatum: '2026-11-16', zaken: [{ id: 'M-7' }] } });
    expect(gezien).toMatchObject([['vlietdorp', { actor: 'C-15', handeling: 'raadplegen', objectId: 'M-7' }]]);

    const elders = await api.vraag('GET', PAD, await api.token('C-15', ['consulent'], 'heuvelstad'));
    expect(elders).toMatchObject({ status: 200, body: { zaken: [] } });
    expect(gezien).toHaveLength(1);
  });

  it('zonder token 401, een andere rol 403, een ongeldige peildatum 400: geen auditregel', async () => {
    expect((await api.vraag('GET', PAD)).status).toBe(401);
    for (const rol of ['teamleider', 'jeugdconsulent', 'inwoner']) {
      expect((await api.vraag('GET', PAD, await api.token('C-15', [rol]))).status).toBe(403);
    }
    const consulent = await api.token('C-15', ['consulent']);
    expect((await api.vraag('GET', `${PAD}?peildatum=2026-02-30`, consulent)).status).toBe(400);
    expect(gezien).toEqual([]);
  });
});
