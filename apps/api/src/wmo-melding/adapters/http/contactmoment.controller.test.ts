import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GesimuleerdeBrp } from '../../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../../personen/domain/koppelen.js';
import { startTestApi, type TestApi, type Testgemeente } from '../../../testhulp/api.testhulp.js';
import {
  KEES_GEGEVENS,
  TESTBSN_A,
  TESTBSN_ONBEKEND,
  TESTNUMMER_ZONDER_ELFPROEF,
} from '../../../testhulp/bsn.testhulp.js';
import { ContactmomentRegistreren, ContactmomentVastleggen } from '../../application/contactmoment.js';
import { GeheugenZaakopslag } from '../../application/geheugen-zaakopslag.testhulp.js';
import { PersoonKoppelen } from '../../application/persoon-koppelen.js';
import type { Transacties } from '../../application/zaakopslag.js';
import { ContactmomentController } from './contactmoment.controller.js';

// De routes van het contactmoment over HTTP (R-019, ADR-0032; #624), met een opslag in het geheugen per gemeente. De rol consulent beslist,
// want een contactmoment heeft geen toewijzing; elke andere rol 403. Tegen de echte database: contactmoment.integratie.test.ts. Synthetisch.
const NU = '2026-11-20T13:00:00.000Z';
const ANONIEM = { kanaal: 'telefoon', onderwerp: 'algemene voorziening' };
const VAN_KEES = { ...ANONIEM, bsn: TESTBSN_A };
const ROUTES: [string, unknown?][] = [['/contactmomenten', VAN_KEES], ['/contactmomenten/K-1/melding']];

let opslag: Record<Testgemeente, GeheugenZaakopslag>;
const transacties: Transacties = {
  binnen: (gemeente, werk) => opslag[gemeente as string as Testgemeente].binnen(gemeente, werk),
};
let teller = 0;
const nieuwId = () => `N-${++teller}`;
let api: TestApi;
let fatima: string;

beforeAll(async () => {
  const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({}), nieuwId);
  api = await startTestApi({
    controllers: [ContactmomentController],
    providers: [
      { provide: ContactmomentVastleggen, useValue: new ContactmomentVastleggen(transacties, () => NU, nieuwId) },
      {
        provide: ContactmomentRegistreren,
        useValue: new ContactmomentRegistreren(transacties, koppelen, nieuwId, () => NU),
      },
    ],
  });
  fatima = await api.token('u-fatima', ['consulent']);
});
afterAll(async () => {
  await api?.sluit();
});

beforeEach(() => {
  opslag = { vlietdorp: new GeheugenZaakopslag(), heuvelstad: new GeheugenZaakopslag() };
  // Alleen Vlietdorp kent Kees; K-1 is van hem, K-2 is anoniem.
  opslag.vlietdorp.personen = [
    { id: 'P-1', bsn: parseBsn(TESTBSN_A), bsnHerkomst: 'H-0', ...KEES_GEGEVENS, gegevensHerkomst: 'H-0' },
  ];
  const k = { kanaal: 'telefoon', onderwerp: 'algemene voorziening', tijdstip: NU, vastgelegdDoor: 'u-daan' } as const;
  opslag.vlietdorp.contactmomenten = [
    { ...k, id: 'K-1', persoon: 'P-1' },
    { ...k, id: 'K-2', persoon: null },
  ];
});

const audit = (gemeente: Testgemeente) =>
  opslag[gemeente].audit.map(({ gemeente: g, regel: r }) => [g, r.actor, r.handeling]);
/** Wat er in Vlietdorp staat: twee contactmomenten en geen melding, zolang niets is vastgelegd. */
const niets = () => {
  expect(opslag.vlietdorp.contactmomenten.map((c) => c.id)).toEqual(['K-1', 'K-2']);
  expect([opslag.vlietdorp.meldingen, opslag.vlietdorp.contactmomentmeldingen.size]).toEqual([[], 0]);
};

describe('een consulent', () => {
  it('anoniem vastleggen: 201 zonder auditregel; met een bekend BSN: 201 met een auditregel, en het BSN komt niet terug', async () => {
    const anoniem = await api.vraag('POST', '/contactmomenten', fatima, ANONIEM);
    expect(anoniem).toMatchObject({ status: 201, body: { soort: 'contactmoment', ...ANONIEM, aanPersoon: false } });
    expect(anoniem.kop.get('cache-control')).toBe('no-store');
    expect(audit('vlietdorp')).toEqual([]);

    const vanKees = await api.vraag('POST', '/contactmomenten', fatima, VAN_KEES);
    expect(vanKees).toMatchObject({ status: 201, body: { ...ANONIEM, aanPersoon: true } });
    expect(JSON.stringify(vanKees.body)).not.toContain(TESTBSN_A);
    expect(audit('vlietdorp')).toEqual([['vlietdorp', 'u-fatima', 'contactmoment vastleggen']]);
  });

  it('registreren als melding, ook van een collega: 201; daarna 409; onbekend 404 en anoniem 422', async () => {
    const registreer = (id: string) => api.vraag('POST', `/contactmomenten/${id}/melding`, fatima);

    expect(await registreer('K-1')).toMatchObject({
      status: 201,
      body: { contactmoment: 'K-1', meldingsdatum: '2026-11-20' },
    });
    expect([
      (await registreer('K-1')).status,
      (await registreer('K-9')).status,
      (await registreer('K-2')).status,
    ]).toEqual([409, 404, 422]);
    expect(opslag.vlietdorp.meldingen).toHaveLength(1);
    expect(audit('vlietdorp').map(([, , handeling]) => handeling)).toEqual([
      'koppelen',
      'registreren als melding',
      ...Array<string>(3).fill('registreren als melding geweigerd'),
    ]);
  });

  it('een persoon die de gemeente niet kent of een onbekend kanaal: 422, met een auditregel als er een BSN bij zat', async () => {
    const onbekend = await api.vraag('POST', '/contactmomenten', fatima, { ...ANONIEM, bsn: TESTBSN_ONBEKEND });
    expect(onbekend.status).toBe(422);
    expect(JSON.stringify(onbekend.body)).not.toContain(TESTBSN_ONBEKEND);
    expect((await api.vraag('POST', '/contactmomenten', fatima, { ...ANONIEM, kanaal: 'brief' })).status).toBe(422);
    expect(audit('vlietdorp')).toEqual([['vlietdorp', 'u-fatima', 'contactmoment vastleggen geweigerd']]);
    niets();
  });

  it.each([
    ['een vrije tekst erbij, met een geldig BSN (#261)', { ...VAN_KEES, notitie: 'x' }, 1],
    ['een vrije tekst erbij, zonder BSN', { ...ANONIEM, notitie: 'x' }, 0],
    ['een nummer dat de elfproef niet haalt', { ...ANONIEM, bsn: TESTNUMMER_ZONDER_ELFPROEF }, 0],
  ])('%s: 400 zonder het nummer, met %3$i auditregel', async (_omschrijving, body, regels) => {
    const antwoord = await api.vraag('POST', '/contactmomenten', fatima, body);

    expect(antwoord.status).toBe(400);
    for (const nummer of [TESTBSN_A, TESTNUMMER_ZONDER_ELFPROEF]) {
      expect(JSON.stringify(antwoord.body)).not.toContain(nummer);
    }
    expect(audit('vlietdorp')).toEqual(
      Array(regels).fill(['vlietdorp', 'u-fatima', 'contactmoment vastleggen geweigerd']),
    );
    niets();
  });

  it('een ID van de verkeerde vorm: 400 zonder auditregel', async () => {
    expect((await api.vraag('POST', '/contactmomenten/K%201/melding', fatima)).status).toBe(400);
    expect(audit('vlietdorp')).toEqual([]);
  });
});

describe('wie er niet bij mag', () => {
  it.each(ROUTES)(
    'POST %s zonder token 401, met een andere rol 403: niets vastgelegd, geen auditregel',
    async (pad, body) => {
      expect((await api.vraag('POST', pad, undefined, body)).status).toBe(401);
      for (const rol of ['inwoner', 'teamleider', 'toetser', 'jeugdconsulent', 'inkomensconsulent', 'beheerder']) {
        const wie = await api.token('u-fatima', [rol]);
        expect([rol, (await api.vraag('POST', pad, wie, body)).status]).toEqual([rol, 403]);
      }
      expect(audit('vlietdorp')).toEqual([]);
      niets();
    },
  );

  it('een consulent van een andere gemeente: Kees en K-1 bestaan daar niet, en in Vlietdorp gebeurt niets', async () => {
    const iris = await api.token('u-iris', ['consulent'], 'heuvelstad');

    expect((await api.vraag('POST', '/contactmomenten', iris, VAN_KEES)).status).toBe(422);
    const k1 = await api.vraag('POST', '/contactmomenten/K-1/melding', iris);
    const k9 = await api.vraag('POST', '/contactmomenten/K-9/melding', iris);
    expect(k1.status).toBe(404);
    expect(k1.body).toEqual(k9.body);
    expect(audit('heuvelstad').map(([, , handeling]) => handeling)).toEqual([
      'contactmoment vastleggen geweigerd',
      'registreren als melding geweigerd',
      'registreren als melding geweigerd',
    ]);
    expect(audit('vlietdorp')).toEqual([]);
    niets();
  });
});
