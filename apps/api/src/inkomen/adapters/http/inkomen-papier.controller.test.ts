import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GeheugenInhoudsopslag } from '../../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../../personen/adapters/testinwoners.js';
import { startTestApi, type TestApi, type Testgemeente } from '../../../testhulp/api.testhulp.js';
import { GeheugenInkomensopslag } from '../../application/geheugen-inkomensopslag.testhulp.js';
import type { Inkomenstransacties } from '../../application/inkomensopslag.js';
import { PapierenAanvraagAannemen } from '../../application/papieren-aanvraag-aannemen.js';
import { InkomenPapierController } from './inkomen-papier.controller.js';

// De routes voor een aanvraag op papier over HTTP (R-097 van inkomen), met de echte guards en een opslag in het geheugen per gemeente.
const NU = '2027-02-10T09:15:00.000Z';
const FORMULIER = '/inkomen/papieren-aanvragen/formulier/2027-02-08';
const OPZOEKEN = '/inkomen/aanvragers/opzoeken';
const AANNEMEN = '/inkomen/papieren-aanvragen';
const BSN = String(TESTINWONERS.karolien.bsn);
const brief = (anders: object = {}) => ({
  bsn: BSN,
  weg: 'post',
  ontvangenOp: '2027-02-08',
  leefvorm: null,
  maandinkomen: null,
  vermogen: null,
  rekeningnummer: null,
  kantoor: null,
  scan: Buffer.from('%PDF-1.7 synthetisch').toString('base64'),
  inzending: randomUUID(),
  ...anders,
});

let opslag: Record<Testgemeente, GeheugenInkomensopslag>;
const transacties: Inkomenstransacties = {
  binnen: (gemeente, werk) => opslag[gemeente as string as Testgemeente].binnen(gemeente, werk),
};
let api: TestApi;
let ivo: string;

beforeAll(async () => {
  api = await startTestApi({
    controllers: [InkomenPapierController],
    providers: [
      {
        provide: PapierenAanvraagAannemen,
        useValue: new PapierenAanvraagAannemen(
          transacties,
          new GeheugenInhoudsopslag(),
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          () => NU,
          randomUUID,
        ),
      },
    ],
  });
  ivo = await api.token('u-ivo', ['inkomensconsulent']);
});
afterAll(async () => {
  await api?.sluit();
});
beforeEach(() => {
  opslag = { vlietdorp: new GeheugenInkomensopslag(), heuvelstad: new GeheugenInkomensopslag() };
  opslag.vlietdorp.teamrollen = { 'u-ivo': ['inkomensconsulent'], 'u-imke': ['inkomensteamleider'] };
  opslag.heuvelstad.teamrollen = { 'u-hanna': ['inkomensconsulent'] };
});

describe('een aanvraag op papier (R-097)', () => {
  it('het formulier, opzoeken en aannemen, ook door de teamleider', async () => {
    const imke = await api.token('u-imke', ['inkomensteamleider']);
    for (const wie of [ivo, imke]) {
      expect(await api.vraag('GET', FORMULIER, wie)).toMatchObject({
        status: 200,
        body: { inkomensmaand: '2027-01-01', vermogensgrens: 826_500, vermogensgrensMetPartner: 1_653_000 },
      });
      expect(await api.vraag('POST', OPZOEKEN, wie, { bsn: BSN })).toMatchObject({
        status: 200,
        body: { geboortedatum: TESTINWONERS.karolien.geboortedatum },
      });
      expect(await api.vraag('POST', AANNEMEN, wie, brief())).toMatchObject({
        status: 201,
        body: { zaaknummer: expect.any(String) },
      });
    }
    expect(opslag.vlietdorp.aanvragen.map((a) => a.ingevoerdDoor)).toEqual(['u-ivo', 'u-imke']);
  });

  it('een scan van bijna 5 MB past', async () => {
    const scan = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(5 * 1024 * 1024 - 5)]).toString('base64');
    expect((await api.vraag('POST', AANNEMEN, ivo, brief({ scan }))).status).toBe(201);
  });

  it('409 met dezelfde sleutel en een andere brief; 422 met de reden, en nooit met het BSN', async () => {
    const inzending = randomUUID();
    expect((await api.vraag('POST', AANNEMEN, ivo, brief({ inzending }))).status).toBe(201);
    expect((await api.vraag('POST', AANNEMEN, ivo, brief({ inzending, weg: 'balie' }))).status).toBe(409);
    for (const pad of [OPZOEKEN, AANNEMEN]) {
      const body = pad === OPZOEKEN ? { bsn: '123456789' } : brief({ bsn: '123456789' });
      const antwoord = await api.vraag('POST', pad, ivo, body);
      expect(antwoord).toMatchObject({ status: 422, body: { reden: 'bsn klopt niet' } });
      expect(JSON.stringify(antwoord.body)).not.toContain('123456789');
    }
    expect(await api.vraag('GET', '/inkomen/papieren-aanvragen/formulier/2027-02-11', ivo)).toMatchObject({
      status: 422,
      body: { reden: 'datum in de toekomst' },
    });
  });

  it('R-098: met een partner in de brief; een fout daarin is 422 met een reden, zonder een van de nummers', async () => {
    const bsn = String(TESTINWONERS.kees.bsn);
    const met = (partner: object) => brief({ leefvorm: 'met partner', partner });
    const gegevens = { soort: 'gegevens', bsn, toestemming: true };
    expect((await api.vraag('POST', AANNEMEN, ivo, met(gegevens))).status).toBe(201);
    expect((await api.vraag('POST', AANNEMEN, ivo, met({ soort: 'zaak tussen partners' }))).status).toBe(201);
    expect(opslag.vlietdorp.aanvragen.map((a) => a.partner?.persoon ?? null)).toEqual([expect.any(String), null]);
    for (const [anders, reden] of [
      [{ bsn: '123456789' }, 'bsn partner klopt niet'],
      [{ bsn: BSN }, 'partner is de aanvrager'],
    ] as const) {
      const antwoord = await api.vraag('POST', AANNEMEN, ivo, met({ ...gegevens, ...anders }));
      expect(antwoord).toMatchObject({ status: 422, body: { reden } });
      expect(JSON.stringify(antwoord.body)).not.toContain(anders.bsn);
    }
    expect(await api.vraag('POST', AANNEMEN, ivo, brief({ leefvorm: 'alleen', partner: gegevens }))).toMatchObject({
      status: 422,
      body: { reden: 'partner past niet bij de leefvorm' },
    });
  });

  it.each([
    ['een partner zonder te zeggen of die meetekende', { partner: { soort: 'gegevens', bsn: BSN } }],
    ['een naam bij de partner', { partner: { soort: 'zaak tussen partners', naam: 'x' } }],
    ['een onbekend veld', { toelichting: 'x' }],
    ['het portaal als weg', { weg: 'portaal' }],
    ['een dag die niet bestaat', { ontvangenOp: '2027-02-30' }],
    ['een scan die geen base64 is', { scan: 'geen base64!' }],
    ['geen sleutel', { inzending: undefined }],
  ])('%s: 400', async (_, anders) => {
    expect((await api.vraag('POST', AANNEMEN, ivo, brief(anders))).status).toBe(400);
    expect((await api.vraag('GET', '/inkomen/papieren-aanvragen/formulier/morgen', ivo)).status).toBe(400);
    expect(opslag.vlietdorp.aanvragen).toEqual([]);
  });
});

describe('wie er niet bij mag', () => {
  it('de rol zonder een team van Inkomen: 403 met een auditregel, en niets opgeslagen', async () => {
    const zonderTeam = await api.token('u-zonder-team', ['inkomensconsulent']);
    expect((await api.vraag('POST', OPZOEKEN, zonderTeam, { bsn: BSN })).status).toBe(403);
    expect((await api.vraag('POST', AANNEMEN, zonderTeam, brief())).status).toBe(403);
    expect(opslag.vlietdorp.audit.map((a) => [a.regel.actor, a.regel.handeling])).toEqual([
      ['u-zonder-team', 'raadplegen geweigerd'],
      ['u-zonder-team', 'aannemen geweigerd'],
    ]);
    expect(opslag.vlietdorp.aanvragen).toEqual([]);
  });

  it('een andere gemeente: wie daar werkt, neemt alleen daar aan, en Ivo met een token van daar niets', async () => {
    const hanna = await api.token('u-hanna', ['inkomensconsulent'], 'heuvelstad');
    const ivoDaar = await api.token('u-ivo', ['inkomensconsulent'], 'heuvelstad');
    expect((await api.vraag('GET', FORMULIER, hanna)).status).toBe(200);
    expect((await api.vraag('POST', OPZOEKEN, hanna, { bsn: TESTINWONERS.anita.bsn })).status).toBe(200);
    expect((await api.vraag('POST', AANNEMEN, hanna, brief({ bsn: TESTINWONERS.anita.bsn }))).status).toBe(201);
    expect((await api.vraag('POST', AANNEMEN, ivoDaar, brief())).status).toBe(403);
    expect(opslag.heuvelstad.aanvragen).toHaveLength(1);
    expect([opslag.vlietdorp.aanvragen, opslag.vlietdorp.audit]).toEqual([[], []]);
  });
});
