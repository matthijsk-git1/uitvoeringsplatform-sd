import 'reflect-metadata';
import { type INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GEEN_GEZAGSVRAAG } from '../../application/besluitroute.testhulp.js';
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
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { LogModule } from '../../../log/log.module.js';
import { TESTBSN_A } from '../../../testhulp/bsn.testhulp.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from '../../application/geheugen-jeugdwerk.testhulp.js';
import { BesluitVoorbereiden } from '../../application/besluit-voorbereiden.js';
import { Beoordelen } from '../../application/beoordelen.js';
import { GezagBehandelen } from '../../application/gezag-behandelen.js';
import { Jeugdbesluiten } from '../../application/jeugdbesluiten.js';
import { JeugddocumentenBehandelen } from '../../application/jeugddocumenten-consulent.js';
import { JeugdstappenBekijken } from '../../application/jeugdstappen-bekijken.js';
import { JeugdwerkVerdelen } from '../../application/jeugdwerk-verdelen.js';
import type { KinderenToetsen } from '../../application/kinderen-toetsen.js';
import { BesluitPerPost } from '../../application/besluit-per-post.js';
import { GESLOTEN_JEUGDZAAK_VELDEN, JeugdzakenBehandelen } from '../../application/jeugdzaken-behandelen.js';
import { toewijzingsberichtenInDeTest } from '../../application/geheugen-toewijzing.testhulp.js';
import { ToewijzingOpnieuwVersturen, ToewijzingZelfAfronden } from '../../application/toewijzing-volgen.js';
import { DossierSluiten } from '../../application/dossier-sluiten.js';
import { JEUGDAANVULBRIEF_VELDEN, JeugdaanvraagAanvullen } from '../../application/aanvullen.js';
import { JeugdaanvraagDoorsturen } from '../../application/aanvraag-doorsturen.js';
import { JeugdzaakSluiten } from '../../application/jeugdzaak-sluiten.js';
import { JeugdzaakeindeInzien } from '../../application/jeugdzaakeinde-inzien.js';
import { JeugdzaakeindeController } from './jeugdzaakeinde.controller.js';
import { JeugdaanvraagIntrekken } from '../../application/jeugdaanvraag-intrekken.js';
import { JEUGDREACTIEBRIEF_VELDEN, ReactieEnUitstel } from '../../application/reactie-en-uitstel.js';
import { WoonplaatsVastleggen } from '../../application/woonplaats-vastleggen.js';
import { type Besluitinhoud, stelBesluitOp, vasteTekst } from '../../domain/besluit.js';
import { BriefNaVerwijzing } from '../../application/brief-na-verwijzing.js';
import { GezagOpvragen } from '../../application/gezag-opvragen.js';
import { GezagsdragersVragen } from '../../application/gezagsdragers-vragen.js';
import { VerwijzingToetsen } from '../../application/verwijzing-toetsen.js';
import { VerzoekenZonderZaak } from '../../application/verzoeken-zonder-zaak.js';
import { JeugdbesluitController } from './jeugdbesluit.controller.js';
import { JeugdverwijzingController } from './jeugdverwijzing.controller.js';
import { JeugddocumentenController } from './jeugddocumenten.controller.js';
import { JeugdWerkplekController } from './jeugd-werkplek.controller.js';

// De routes van Jeugd in de werkplek over HTTP (R-041 in docs/context/jeugd/regels.md), met de echte guards en
// tokencontrole en de opslag in het geheugen. Elke route met elke rol (V-J21; dreigingsmodel `jeugd.md` JG-I6): de Wmo
// krijgt op een nummer precies het antwoord van "bestaat niet", en op een lijst 403.
const namen = ['vlietdorp', 'heuvelstad'];
const gemeenten = namen.map((g) => parseGemeente(g, namen));
const NU = '2027-02-22T10:00:00.000Z';
let opslag = new GeheugenJeugdwerk();
const transacties: Pick<GeheugenJeugdwerk, 'binnen'> = { binnen: (gemeente, werk) => opslag.binnen(gemeente, werk) };

const inhoud = new GeheugenInhoudsopslag();
const berichten = toewijzingsberichtenInDeTest();

/** De bron zegt altijd "bevoegd"; elke toets wordt vastgelegd, zoals in het echt. */
const toets: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
  vanDeAanvrager: async (_gemeente, aanvraag, handeling, tijdstip) => ({
    bevoegdheid: { regel: 'R-039', uitkomst: 'bevoegd', andereOuderNodig: false },
    legVast: (o) =>
      o.voegVaststellingToe({
        id: `JV-${opslag.vaststellingen.length + 1}`,
        ouder: 'p-ouder',
        jeugdige: 'p-kind',
        aanvraag,
        handeling,
        bron: 'test',
        antwoord: 'eenhoofdig ouderlijk gezag',
        inOnderzoek: false,
        uitkomst: 'bevoegd',
        tijdstip,
      }),
  }),
};

/** De bron die zegt wie het gezag heeft, zwijgt hier: dat is ook een antwoord. */
const gezagsdragers = new GezagsdragersVragen(
  { naam: 'test', gezagOver: () => Promise.reject(new Error('stil')), kinderenVan: async () => [] },
  { bevraag: async () => undefined },
  transacties,
  () => 'JG-1',
);

@Module({
  controllers: [
    JeugdWerkplekController,
    JeugdzaakeindeController,
    JeugdbesluitController,
    JeugddocumentenController,
    JeugdverwijzingController,
  ],
  providers: [
    { provide: VerzoekenZonderZaak, useValue: new VerzoekenZonderZaak(transacties, () => NU) },
    { provide: VerwijzingToetsen, useValue: new VerwijzingToetsen(transacties, () => NU) },
    { provide: GezagOpvragen, useValue: new GezagOpvragen(transacties, gezagsdragers, () => NU) },
    { provide: BriefNaVerwijzing, useValue: new BriefNaVerwijzing(transacties, gezagsdragers, () => NU) },
    { provide: JeugdzakenBehandelen, useValue: new JeugdzakenBehandelen(transacties, () => NU) },
    { provide: JeugdwerkVerdelen, useValue: new JeugdwerkVerdelen(transacties, () => NU) },
    { provide: JeugdstappenBekijken, useValue: new JeugdstappenBekijken(transacties, () => NU) },
    { provide: Beoordelen, useValue: new Beoordelen(transacties, () => NU) },
    {
      provide: JeugddocumentenBehandelen,
      useValue: new JeugddocumentenBehandelen(
        transacties,
        inhoud,
        () => NU,
        () => 'JD-1',
      ),
    },
    { provide: WoonplaatsVastleggen, useValue: new WoonplaatsVastleggen(transacties, () => NU) },
    { provide: BesluitVoorbereiden, useValue: new BesluitVoorbereiden(transacties, berichten, () => NU) },
    {
      provide: ToewijzingOpnieuwVersturen,
      useValue: new ToewijzingOpnieuwVersturen(transacties, berichten, () => NU),
    },
    { provide: ToewijzingZelfAfronden, useValue: new ToewijzingZelfAfronden(transacties, () => NU) },
    {
      provide: Jeugdbesluiten,
      useValue: new Jeugdbesluiten(
        transacties,
        toets,
        GEEN_GEZAGSVRAAG,
        berichten,
        () => NU,
        () => 'bericht-1',
        'proefversie',
      ),
    },
    { provide: BesluitPerPost, useValue: new BesluitPerPost(transacties, toets, berichten, () => NU) },
    {
      provide: ReactieEnUitstel,
      useValue: new ReactieEnUitstel(
        transacties,
        toets,
        () => NU,
        () => 'bericht-3',
      ),
    },
    {
      provide: JeugdaanvraagAanvullen,
      useValue: new JeugdaanvraagAanvullen(
        transacties,
        toets,
        () => NU,
        () => 'bericht-4',
      ),
    },
    { provide: GezagBehandelen, useValue: new GezagBehandelen(transacties, () => NU) },
    { provide: DossierSluiten, useValue: new DossierSluiten(transacties, () => NU) },
    {
      provide: JeugdaanvraagDoorsturen,
      useValue: new JeugdaanvraagDoorsturen(
        transacties,
        toets,
        () => NU,
        () => 'bericht-5',
      ),
    },
    {
      provide: JeugdzaakSluiten,
      useValue: new JeugdzaakSluiten(
        transacties,
        toets,
        () => NU,
        () => 'bericht-6',
      ),
    },
    { provide: JeugdzaakeindeInzien, useValue: new JeugdzaakeindeInzien(transacties, toets, () => NU) },
    {
      provide: JeugdaanvraagIntrekken,
      useValue: new JeugdaanvraagIntrekken(
        transacties,
        toets,
        () => NU,
        () => 'bericht-2',
      ),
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
  const module = await Test.createTestingModule({ imports: [LogModule, AuthenticatieModule, TestModule] })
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
  opslag = new GeheugenJeugdwerk();
  opslag.teams = [
    {
      gemeente: 'vlietdorp',
      id: 'jeugd',
      naam: 'Team Jeugd',
      leiders: ['u-joost'],
      consulenten: ['u-jasmijn', 'u-jelle'],
    },
  ];
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1') }];
});

const token = (sub: string, rollen: string[], realm = 'vlietdorp') =>
  maakToken(sleutels, { realm, sub, rollen, ...(rollen.includes('inwoner') && { bsn: TESTBSN_A }) });
const joost = () => token('u-joost', ['jeugdteamleider']);
const jasmijn = () => token('u-jasmijn', ['jeugdconsulent']);

async function vraag(methode: string, pad: string, bearer?: string, body?: unknown) {
  const antwoord = await fetch(`${basis}/jeugd${pad}`, {
    method: methode,
    headers: {
      ...(bearer !== undefined && { authorization: `Bearer ${bearer}` }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: antwoord.status, body: (await antwoord.json()) as unknown, kop: antwoord.headers };
}

/** Jamila stelde het besluit van JA-1 vast, voor een ouder die niet instemde met het portaal. */
function zetVastgesteldBesluitNeer(): void {
  const inhoud: Besluitinhoud = {
    uitkomst: 'toekenning',
    afwijzing: null,
    aanbieder: 'aanbieder-a',
    motivering: 'x',
    ingangsdatum: kalenderdatum('2027-04-01'),
    einddatum: kalenderdatum('2027-09-30'),
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    redenNietViaBerichtenverkeer: null,
    telefoonOuder: null,
    gezagsdrager: null,
  };
  const besluit = stelBesluitOp(
    vasteTekst({ gemeente: 'Vlietdorp', functie: 'teammanager', mandaatbesluit: 'Mandaatbesluit (synthetisch)' }),
    {
      datumVanOntvangst: kalenderdatum('2027-02-08'),
      voorziening: 'x',
      kind: 'Kai',
      aanbieder: 'Aanbieder A',
      artikelVerordening: null,
    },
    inhoud,
    kalenderdatum('2027-02-22'),
  );
  if (besluit === undefined) throw new Error('geen besluit');
  const bij = { aanvraag: 'JA-1', tijdstip: NU, actor: 'u-jasmijn' };
  opslag.concepten.push({ ...bij, versie: 1, inhoud });
  opslag.besluiten.push({
    aanvraag: 'JA-1',
    concept: 1,
    actor: 'u-jamila',
    besluit,
    kanaal: 'post',
    bekendgemaaktOp: null,
    programmaversie: 'proefversie',
    rol: 'jeugdbesluitvormer',
  });
}

const PDF = Buffer.from('%PDF-1.7 synthetisch').toString('base64');
const EERSTE = { van: null, naar: 'u-jasmijn' };
const OVERDRACHT = { van: 'u-jasmijn', naar: 'u-jelle', reden: 'afwezig' };
const DOORSTURING = { soort: 'andere instantie', naar: 'Instantie X', dag: '2027-02-22', reden: 'Synthetisch' };
const OP_EEN_AANVRAAG: [string, string, unknown?][] = [
  ['GET', ''],
  ['POST', '/oppakken'],
  ['POST', '/toewijzen', { van: 'u-jasmijn', naar: 'u-jelle', reden: 'afwezig' }],
  ['POST', '/ander-team', { van: 'u-jasmijn', naar: 'jeugd-2', reden: 'anders', toelichting: 'Synthetisch' }],
  ['POST', '/andere-ouder', { uitkomst: 'bezwaar', dag: '2027-02-10', manier: 'telefoon' }],
  ['POST', '/blokkade', { reden: 'uitspraak nog niet in de bron' }],
  ['POST', '/blokkade/opheffen'],
  ['GET', '/beoordeling'],
  ['PUT', '/beoordeling', { versie: 0 }],
  ['POST', '/woonplaats', { uitkomst: 'in deze gemeente', grond: 'woonadres' }],
  ['GET', '/besluit'],
  ['PUT', '/besluit', { versie: 0 }],
  ['POST', '/besluit/aanbieden', { versie: 0 }],
  ['POST', '/besluit/brief'],
  ['POST', '/besluit/brief/p-ouder'],
  ['GET', '/verwijzing'],
  ['PUT', '/verwijzing', { versie: 0 }],
  ['POST', '/gezag'],
  ['POST', '/besluit/verzending', { dag: '2027-02-22' }],
  ['POST', '/besluit/reactieverzoek', { afwijking: 'x', uiterlijk: '2027-03-08' }],
  ['POST', '/besluit/reactieverzoek/brief'],
  ['POST', '/besluit/reactie', { vraag: 1, dag: '2027-02-22', weg: 'telefoon', inhoud: 'x' }],
  [
    'POST',
    '/besluit/uitstel',
    { ingestemdOp: '2027-02-22', weg: 'brief', eersteDag: '2027-02-22', laatsteDag: '2027-02-28' },
  ],
  ['POST', '/besluit/aanvulverzoek', { stukken: ['x'], uiterlijk: '2027-03-08' }],
  ['POST', '/besluit/aanvulverzoek/brief'],
  ['POST', '/besluit/aanvulling', { stuk: 1, dag: '2027-02-22', weg: 'balie' }],
  ['POST', '/taken/afhandelen', { taak: 'bevoegdheid veranderd' }],
  ['POST', '/toewijzing/opnieuw-versturen', {}],
  ['POST', '/toewijzing/zelf-afronden', { uitkomst: 'anders', toelichting: 'Synthetisch' }],
  ['GET', '/documenten'],
  ['POST', '/documenten', { soort: 'ander stuk', inhoud: PDF }],
  ['GET', '/documenten/JD-1'],
  ['POST', '/documenten/JD-1/vrijgeven'],
  ['POST', '/sluiten'],
  ['POST', '/intrekking', { dag: '2027-02-22', weg: 'telefoon' }],
  ['POST', '/intrekking/brief'],
  ['GET', '/einde'],
  ['POST', '/doorsturen', DOORSTURING],
  ['POST', '/sluiten-zonder-besluit', { reden: 'overleden' }],
  ['POST', '/heropenen'],
  ['POST', '/einde/brief'],
];
const ROUTES: [string, string, unknown?][] = [
  ['GET', '/werkvoorraad'],
  ['GET', '/werkvoorraad/gesloten'],
  ['GET', '/teams'],
  ['GET', '/mijn-teams'],
  ['POST', '/teams/jeugd/overdragen', OVERDRACHT],
  ['GET', '/verzoeken-zonder-zaak'],
  ['GET', '/besluiten'],
  ['GET', '/besluiten/JA-1'],
  ['POST', '/besluiten/JA-1/vaststellen', { versie: 1, beoordelingsversie: 1 }],
  ['POST', '/besluiten/JA-1/terugsturen', { versie: 1, beoordelingsversie: 1, reden: 'x' }],
  ...OP_EEN_AANVRAAG.map(([m, p, b]): [string, string, unknown?] => [m, `/aanvragen/JA-1${p}`, b]),
];

describe('de route van de medewerkers van Jeugd', () => {
  it('toewijzen, zien, oppakken en herverdelen, zonder iets te bewaren in een cache', async () => {
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE)).toMatchObject({
      status: 200,
      body: { id: 'JA-1', consulent: 'u-jasmijn' },
    });
    const lijst = await vraag('GET', '/werkvoorraad', await jasmijn());
    expect(lijst).toMatchObject({ status: 200, body: [{ id: 'JA-1', stand: 'toegewezen' }] });
    expect(lijst.kop.get('cache-control')).toBe('no-store');
    expect(await vraag('GET', '/aanvragen/JA-1', await jasmijn())).toMatchObject({ status: 200, body: { id: 'JA-1' } });
    expect(await vraag('POST', '/aanvragen/JA-1/oppakken', await jasmijn())).toMatchObject({
      status: 200,
      body: { id: 'JA-1', stand: 'in behandeling' },
    });
    expect(await vraag('GET', '/teams', await joost())).toMatchObject({
      status: 200,
      body: [{ id: 'jeugd', aanvragen: [{ id: 'JA-1', consulent: 'u-jasmijn' }] }],
    });
  });

  it('werk in één keer overdragen en een aanvraag naar een ander team: daarna kan Joost er niet meer bij', async () => {
    const jeugd2 = { id: 'jeugd-2', naam: 'Team Jeugd 2', leiders: ['u-jorien'], consulenten: [] };
    opslag.teams.push({ gemeente: 'vlietdorp', ...jeugd2 });
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await vraag('GET', '/mijn-teams', await joost())).toMatchObject({
      status: 200,
      body: [{ id: 'jeugd', consulenten: [{ id: 'u-jasmijn' }, { id: 'u-jelle' }] }],
    });
    expect(await vraag('POST', '/teams/jeugd/overdragen', await joost(), OVERDRACHT)).toMatchObject({
      status: 200,
      body: { team: 'jeugd', consulent: 'u-jelle', aanvragen: [{ id: 'JA-1' }] },
    });
    // Een teamleider van een ander team krijgt hetzelfde als bij een team dat niet bestaat.
    const jorien = await token('u-jorien', ['jeugdteamleider']);
    const bestaatNiet = await vraag('POST', '/teams/jeugd-9/overdragen', jorien, OVERDRACHT);
    expect(await vraag('POST', '/teams/jeugd/overdragen', jorien, OVERDRACHT)).toMatchObject({
      status: 404,
      body: bestaatNiet.body,
    });
    const naar = { van: 'u-jelle', naar: 'jeugd-2', reden: 'te hoge belasting' };
    expect(await vraag('POST', '/aanvragen/JA-1/ander-team', await joost(), naar)).toMatchObject({
      status: 200,
      body: { id: 'JA-1', team: 'jeugd-2' },
    });
    expect((await vraag('POST', '/aanvragen/JA-1/ander-team', await joost(), naar)).status).toBe(404);
  });

  it('een verouderde lijst 409 en een fout in de inhoud 422, elk met de reden', async () => {
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE)).toMatchObject({
      status: 409,
      body: { reden: 'toewijzing veranderd' },
    });
    const zonderReden = { van: 'u-jasmijn', naar: 'u-jelle' };
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), zonderReden)).toMatchObject({
      status: 422,
      body: { reden: 'reden ontbreekt' },
    });
  });

  it('de andere ouder en de blokkade: pas na het oppakken, met de reden als het niet past', async () => {
    const wie = await jasmijn();
    const doe = (pad: string, body?: unknown) => vraag('POST', `/aanvragen/JA-1${pad}`, wie, body);
    const uitkomst = { uitkomst: 'niet bereikt', dag: '2027-02-10', manier: 'brief' };
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await doe('/andere-ouder', uitkomst)).toMatchObject({ status: 409, body: { reden: 'nog niet opgepakt' } });

    await doe('/oppakken');
    expect(await doe('/andere-ouder', uitkomst)).toMatchObject({ status: 200, body: { uitkomst: 'niet bereikt' } });
    expect(await doe('/andere-ouder', {})).toMatchObject({ status: 422, body: { reden: 'uitkomst ontbreekt' } });
    expect((await doe('/andere-ouder', { ...uitkomst, naam: 'x' })).status).toBe(400);
    expect(await doe('/blokkade/opheffen')).toMatchObject({ status: 409, body: { reden: 'geen blokkade' } });
    const blokkade = { reden: 'onduidelijk wie het gezag heeft' };
    expect(await doe('/blokkade', blokkade)).toMatchObject({ status: 200, body: { geblokkeerd: true } });
    expect(await vraag('GET', '/aanvragen/JA-1', wie)).toMatchObject({
      body: { blokkade, andereOuder: { uitkomsten: [uitkomst] } },
    });
    expect(await doe('/blokkade/opheffen')).toMatchObject({ status: 200, body: { geblokkeerd: false } });
  });

  it('sluiten kan niet zolang er iets openstaat: 409 met precies wat (R-046)', async () => {
    const wie = await jasmijn();
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await vraag('POST', '/aanvragen/JA-1/sluiten', wie)).toMatchObject({
      status: 409,
      body: { reden: 'nog niet opgepakt' },
    });
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    expect(await vraag('POST', '/aanvragen/JA-1/sluiten', wie)).toMatchObject({
      status: 409,
      body: { reden: 'er staat nog iets open', openstaand: ['besluit niet bekendgemaakt'] },
    });
  });

  it('de beoordeling: opslaan, wat er ontbreekt, een oude versie 409 en een fout 422', async () => {
    const wie = await jasmijn();
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    const slaOp = (body: unknown) => vraag('PUT', '/aanvragen/JA-1/beoordeling', wie, body);
    expect(await slaOp({ versie: 0, hulpvraag: 'x' })).toMatchObject({ status: 200, body: { versie: 1 } });
    expect(await vraag('GET', '/aanvragen/JA-1/beoordeling', wie)).toMatchObject({
      status: 200,
      body: { versie: 1, hulpvraag: 'x', ontbreekt: expect.arrayContaining(['betrokkenheid van het kind']) },
    });
    expect(await slaOp({ versie: 0 })).toMatchObject({ status: 409, body: { reden: 'beoordeling veranderd' } });
    // Zes volle onderdelen in tekens van drie bytes passen in de standaardgrens van een verzoek.
    const vol = '€'.repeat(4000);
    const delen = ['hulpvraag', 'problemen', 'nodigeHulp', 'eigenMogelijkheden', 'andereWet', 'betrokkenheidKind'];
    const volleBody = { versie: 1, ...Object.fromEntries(delen.map((d) => [d, vol])) };
    expect(await slaOp(volleBody)).toMatchObject({ status: 200, body: { versie: 2 } });
    expect(await slaOp({ versie: 2, problemen: `${vol}x` })).toMatchObject({
      status: 422,
      body: { reden: 'tekst te lang' },
    });
    for (const body of [{}, { versie: 1, onbekend: 'x' }, { versie: -1 }]) expect((await slaOp(body)).status).toBe(400);
  });

  it('het besluit: woonplaats, concept, aanbieden en vaststellen, met de reden als het niet kan', async () => {
    const wie = await jasmijn();
    const jamila = await token('u-jamila', ['jeugdbesluitvormer']);
    const doe = (methode: string, pad: string, body?: unknown) => vraag(methode, `/aanvragen/JA-1${pad}`, wie, body);
    const aanvraag = jeugdaanvraag('JA-1', { instemmingPortaalOp: NU });
    opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag }];
    // Onder de twaalf: anders gaat het besluit per post.
    opslag.personen = { 'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2019-05-01' } };
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    const concept = {
      aanbieder: 'aanbieder-a',
      motivering: 'x',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    };
    expect(await doe('PUT', '/besluit', { versie: 0, ...concept })).toMatchObject({
      status: 409,
      body: { reden: 'nog niet opgepakt' },
    });
    await doe('POST', '/oppakken');
    expect(await doe('PUT', '/besluit', { versie: 0 })).toMatchObject({ status: 200, body: { versie: 1 } });
    expect(await doe('PUT', '/besluit', { versie: 1, aanbieder: 'onbekend' })).toMatchObject({
      status: 422,
      body: { reden: 'onbekende aanbieder' },
    });
    expect((await doe('PUT', '/besluit', { versie: 1, tarief: 3 })).status).toBe(400);
    expect(await doe('PUT', '/besluit', { versie: 1, ...concept })).toMatchObject({ status: 200, body: { versie: 2 } });
    expect(await doe('POST', '/besluit/aanbieden', { versie: 2 })).toMatchObject({
      status: 422,
      body: { reden: 'onvolledig', ontbreekt: expect.arrayContaining(['betrokkenheid van het kind']) },
    });
    const delen = ['hulpvraag', 'problemen', 'nodigeHulp', 'eigenMogelijkheden', 'andereWet', 'betrokkenheidKind'];
    const beoordeling = Object.fromEntries(delen.map((d) => [d, 'x']));
    await doe('PUT', '/beoordeling', { versie: 0, ...beoordeling, verantwoordelijke: 'jeugdprofessional' });
    expect(await doe('POST', '/woonplaats', { uitkomst: 'in deze gemeente' })).toMatchObject({
      status: 422,
      body: { reden: 'grond ontbreekt' },
    });
    const woonplaats = { uitkomst: 'in deze gemeente', grond: 'woonadres' };
    expect((await doe('POST', '/woonplaats', woonplaats)).status).toBe(200);
    expect(await vraag('GET', '/besluiten/JA-1', jamila)).toMatchObject({ status: 404 });
    expect(await doe('POST', '/besluit/aanbieden', { versie: 2 })).toMatchObject({
      status: 200,
      body: { stand: 'wacht op vaststellen' },
    });

    expect(await vraag('GET', '/besluiten', jamila)).toMatchObject({ status: 200, body: [{ id: 'JA-1' }] });
    expect(await vraag('GET', '/besluiten/JA-1', jamila)).toMatchObject({
      status: 200,
      body: { versie: 2, beoordelingsversie: 1 },
    });
    // Terugsturen met een reden (AUD-066); daarna biedt de consulent versie 2 nog eens aan, als versie 3.
    const stuurTerug = (body: unknown) => vraag('POST', '/besluiten/JA-1/terugsturen', jamila, body);
    for (const body of [{}, { versie: 2, reden: 'x' }, { versie: 2, beoordelingsversie: 1, reden: 'x', wie: 'y' }]) {
      expect((await stuurTerug(body)).status).toBe(400);
    }
    expect(await stuurTerug({ versie: 2, beoordelingsversie: 1 })).toMatchObject({
      status: 422,
      body: { reden: 'reden ontbreekt' },
    });
    expect(await stuurTerug({ versie: 2, beoordelingsversie: 1, reden: 'Leg uit.' })).toEqual({
      status: 200,
      kop: expect.anything(),
      body: { id: 'JA-1' },
    });
    expect(await doe('GET', '/besluit')).toMatchObject({
      body: { stand: 'teruggestuurd', teruggestuurd: { reden: 'Leg uit.' } },
    });
    expect(await vraag('GET', '/besluiten/JA-1', jamila)).toMatchObject({ status: 404 });
    expect((await doe('POST', '/besluit/aanbieden', { versie: 2 })).body).toMatchObject({ versie: 3 });

    const stelVast = (body: unknown) => vraag('POST', '/besluiten/JA-1/vaststellen', jamila, body);
    expect(await stelVast({ versie: 1, beoordelingsversie: 1 })).toMatchObject({
      status: 409,
      body: { reden: 'concept veranderd' },
    });
    expect(await stelVast({ versie: 3, beoordelingsversie: 0 })).toMatchObject({
      status: 409,
      body: { reden: 'beoordeling veranderd' },
    });
    for (const body of [{}, { versie: 2 }, { beoordelingsversie: 1 }]) expect((await stelVast(body)).status).toBe(400);
    expect(await stelVast({ versie: 3, beoordelingsversie: 1 })).toMatchObject({
      status: 200,
      body: { id: 'JA-1', dagtekening: '2027-02-22', bezwaarTot: '2027-04-05' },
    });
    expect(await stelVast({ versie: 3, beoordelingsversie: 1 })).toMatchObject({
      status: 409,
      body: { reden: 'al bekendgemaakt' },
    });
    expect(await doe('GET', '')).toMatchObject({
      body: { toewijzing: { toewijzingsnummer: 1, stand: 'klaargezet', magOpnieuwVersturen: false } },
    });
    const opnieuw = (body: unknown) => doe('POST', '/toewijzing/opnieuw-versturen', body);
    expect(await opnieuw({ telefoon: '' })).toMatchObject({
      status: 409,
      body: { reden: 'bericht nog niet verzonden' },
    });
    const bericht = opslag.aanbieder.berichten[0]?.id ?? '';
    const taakOver = (id: string, reden: 'afgekeurd' | 'niet verzonden') =>
      opslag.aanbieder.voegTaakToe({
        toewijzing: opslag.aanbieder.toewijzingen[0]?.id ?? '',
        bericht: id,
        reden,
        tijdstip: NU,
      });
    taakOver(bericht, 'afgekeurd');
    expect(await opnieuw({ telefoon: '112' })).toMatchObject({
      status: 422,
      body: { reden: 'geen Nederlands telefoonnummer' },
    });
    expect((await opnieuw({ telefoon: '', nummer: 3 })).status).toBe(400);
    expect(await opnieuw({ telefoon: '' })).toMatchObject({ status: 200, body: { id: 'JA-1', stand: 'klaargezet' } });
    expect(await doe('POST', '/taken/afhandelen', { taak: 'iets' })).toMatchObject({
      status: 422,
      body: { reden: 'onbekende taak' },
    });
    expect(await doe('POST', '/taken/afhandelen', { taak: 'toewijzing: afgekeurd', uitkomst: 'anders' })).toMatchObject(
      {
        status: 422,
        body: { reden: 'toelichting ontbreekt' },
      },
    );

    // Zelf afronden (R-044): alleen zolang het bericht wacht, met een uitkomst en een toelichting.
    const rondAf = (body: unknown) => doe('POST', '/toewijzing/zelf-afronden', body);
    const GEREGELD = { uitkomst: 'hulp gaat niet door', toelichting: 'Synthetische toelichting' };
    expect(await rondAf(GEREGELD)).toMatchObject({ status: 409, body: { reden: 'niets af te ronden' } });
    taakOver(opslag.aanbieder.berichten[1]?.id ?? '', 'niet verzonden');
    expect(await rondAf({ uitkomst: 'geregeld' })).toMatchObject({
      status: 422,
      body: { reden: 'onbekende uitkomst' },
    });
    expect((await rondAf({ ...GEREGELD, bericht: 'JU-1' })).status).toBe(400);
    expect(await rondAf(GEREGELD)).toMatchObject({ status: 200, body: { id: 'JA-1', stand: 'ingetrokken' } });
    expect(await doe('GET', '')).toMatchObject({
      body: { taken: [], toewijzing: { stand: 'ingetrokken', afrondingen: [{ ...GEREGELD, vastgelegdOp: NU }] } },
    });
  });

  it('een besluit per post: de brief, en de dag van verzending, elk met de reden als het niet kan', async () => {
    const wie = await jasmijn();
    const doe = (pad: string, body?: unknown) => vraag('POST', `/aanvragen/JA-1/besluit${pad}`, wie, body);
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    expect(await doe('/brief')).toMatchObject({ status: 409, body: { reden: 'nog niet vastgesteld' } });
    zetVastgesteldBesluitNeer();

    expect(await doe('/verzending', { dag: '2027-02-22' })).toMatchObject({
      status: 422,
      body: { reden: 'brief nog niet geopend' },
    });
    const brief = await doe('/brief');
    expect(brief).toMatchObject({ status: 200, body: { zaaknummer: '2027-000001', dagtekening: '2027-02-22' } });
    expect(brief.kop.get('cache-control')).toBe('no-store');
    for (const body of [{ dag: 3 }, { dag: '2027-02-22', adres: 'x' }]) {
      expect((await doe('/verzending', body)).status).toBe(400);
    }
    expect(await doe('/verzending', {})).toMatchObject({ status: 422, body: { reden: 'verzenddag is geen datum' } });
    expect(await doe('/verzending', { dag: '2027-02-22' })).toMatchObject({
      status: 200,
      body: { id: 'JA-1', verzondenOp: '2027-02-22', bezwaarTot: '2027-04-05' },
    });
    expect(await doe('/verzending', { dag: '2027-02-22' })).toMatchObject({
      status: 409,
      body: { reden: 'al bekendgemaakt' },
    });
  });

  describe('afwijzen, eerst laten reageren en uitstel (R-093, R-094)', () => {
    const AFWIJZING = {
      uitkomst: 'afwijzing',
      motivering: 'Synthetische motivering.',
      afwijzing: { gronden: ['andere wet'], steuntOpAfwijkendeGegevens: true },
    };
    const VRAAG = { afwijking: 'Synthetische afwijking.', uiterlijk: '2027-03-01' };
    const opgepakt = async () => {
      const wie = await jasmijn();
      await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
      await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
      return (methode: string, pad: string, body?: unknown) => vraag(methode, `/aanvragen/JA-1${pad}`, wie, body);
    };

    it('van het concept via de vraag en de reactie naar de besluitvormer', async () => {
      const doe = await opgepakt();
      const delen = ['hulpvraag', 'problemen', 'nodigeHulp', 'eigenMogelijkheden', 'andereWet', 'betrokkenheidKind'];
      const volledig = { ...Object.fromEntries(delen.map((d) => [d, 'x'])), verantwoordelijke: 'jeugdprofessional' };
      await doe('PUT', '/beoordeling', { versie: 0, ...volledig });
      await doe('POST', '/woonplaats', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
      expect(await doe('PUT', '/besluit', { versie: 0, ...AFWIJZING })).toMatchObject({
        status: 200,
        body: { versie: 1, uitkomst: 'afwijzing', eerstReageren: 'reactie nog niet gevraagd' },
      });
      expect(await doe('POST', '/besluit/aanbieden', { versie: 1 })).toMatchObject({
        status: 422,
        body: { reden: 'reactie nog niet gevraagd' },
      });

      expect(await doe('POST', '/besluit/reactieverzoek/brief')).toMatchObject({
        status: 409,
        body: { reden: 'geen reactie gevraagd' },
      });
      expect(await doe('POST', '/besluit/reactieverzoek', VRAAG)).toMatchObject({
        status: 200,
        body: { id: 'JA-1', uiterlijk: '2027-03-01', kanaal: 'post' },
      });
      expect(await doe('POST', '/besluit/reactieverzoek', VRAAG)).toMatchObject({
        status: 409,
        body: { reden: 'reactie al gevraagd' },
      });
      const brief = await doe('POST', '/besluit/reactieverzoek/brief');
      expect(brief.status).toBe(200);
      expect(brief.kop.get('cache-control')).toBe('no-store');
      expect(Object.keys(brief.body as object).sort()).toEqual([...JEUGDREACTIEBRIEF_VELDEN].sort());

      const reactie = { vraag: 1, dag: '2027-02-22', weg: 'balie', inhoud: 'Synthetische reactie.' };
      expect(await doe('POST', '/besluit/reactie', reactie)).toMatchObject({
        status: 200,
        body: { id: 'JA-1', gereageerdOp: '2027-02-22' },
      });
      expect(await doe('POST', '/besluit/reactie', reactie)).toMatchObject({
        status: 409,
        body: { reden: 'geen reactie verwacht' },
      });
      expect((await doe('POST', '/besluit/aanbieden', { versie: 1 })).status).toBe(200);
    });

    it('om aanvulling vragen, de brief, en dat een stuk er is; twee keer vragen of vastleggen 409 (R-094)', async () => {
      const doe = await opgepakt();
      const vraagOm = { stukken: ['een synthetisch verslag'], uiterlijk: '2027-03-01' };
      const stuk = { stuk: 1, dag: '2027-02-22', weg: 'balie' };
      expect(await doe('POST', '/besluit/aanvulverzoek/brief')).toMatchObject({
        status: 409,
        body: { reden: 'geen aanvulling gevraagd' },
      });
      expect(await doe('POST', '/besluit/aanvulverzoek', vraagOm)).toMatchObject({
        status: 200,
        body: { id: 'JA-1', uiterlijk: '2027-03-01', kanaal: 'post' },
      });
      expect(await doe('POST', '/besluit/aanvulverzoek', vraagOm)).toMatchObject({
        status: 409,
        body: { reden: 'aanvulling al gevraagd' },
      });
      expect(await doe('POST', '/besluit/aanvulling', stuk)).toMatchObject({
        status: 409,
        body: { reden: 'aanvulbrief nog niet geopend' },
      });
      const brief = await doe('POST', '/besluit/aanvulverzoek/brief');
      expect(brief.status).toBe(200);
      expect(brief.kop.get('cache-control')).toBe('no-store');
      expect(Object.keys(brief.body as object).sort()).toEqual([...JEUGDAANVULBRIEF_VELDEN].sort());
      expect(await doe('POST', '/besluit/aanvulling', stuk)).toMatchObject({
        status: 200,
        body: { id: 'JA-1', ontvangenOp: '2027-02-22', stand: 'compleet' },
      });
      expect(await doe('POST', '/besluit/aanvulling', stuk)).toMatchObject({
        status: 409,
        body: { reden: 'stuk is er al' },
      });
    });

    it('uitstel: het nieuwe einde; een manier die niet kan 422', async () => {
      const doe = await opgepakt();
      const uitstel = { ingestemdOp: '2027-02-22', weg: 'e-mail', eersteDag: '2027-02-22', laatsteDag: '2027-02-28' };
      expect(await doe('POST', '/besluit/uitstel', uitstel)).toMatchObject({
        status: 200,
        body: { id: 'JA-1', uitersteDatum: '2027-04-12' },
      });
      expect(await doe('POST', '/besluit/uitstel', { ...uitstel, weg: 'telefoon' })).toMatchObject({
        status: 422,
        body: { reden: 'onbekende manier van instemmen' },
      });
    });

    it('een onbekend veld of een verkeerd type 400, een lege invoer 422', async () => {
      const doe = await opgepakt();
      for (const [methode, pad, body] of [
        ['PUT', '', { versie: 0, ...AFWIJZING, afwijzing: { gronden: 'andere wet' } }],
        ['PUT', '', { versie: 0, ...AFWIJZING, afwijzing: { opvang: true } }],
        ['POST', '/reactieverzoek', { ...VRAAG, extra: 1 }],
        ['POST', '/reactie', { dag: 1 }],
        ['POST', '/uitstel', { eersteDag: null }],
        ['POST', '/aanvulverzoek', { stukken: 'een verslag' }],
        ['POST', '/aanvulling', { stuk: 0 }],
      ] as const) {
        expect((await doe(methode, `/besluit${pad}`, body)).status).toBe(400);
      }
      expect(opslag.concepten).toEqual([]);
      await doe('PUT', '/besluit', { versie: 0, ...AFWIJZING });
      for (const pad of ['reactieverzoek', 'uitstel', 'aanvulverzoek']) {
        expect((await doe('POST', `/besluit/${pad}`, {})).status).toBe(422);
      }
    });
  });

  it('een aanvraag intrekken (R-049): de brief, en de reden als het niet kan', async () => {
    const wie = await jasmijn();
    const doe = (pad: string, body?: unknown) => vraag('POST', `/aanvragen/JA-1/intrekking${pad}`, wie, body);
    const invoer = { dag: '2027-02-22', weg: 'telefoon' };
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await doe('', invoer)).toMatchObject({ status: 409, body: { reden: 'nog niet opgepakt' } });
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    expect(await doe('/brief')).toMatchObject({ status: 409, body: { reden: 'niet ingetrokken' } });
    for (const body of [
      { dag: 3, weg: 'brief' },
      { ...invoer, reden: 'x' },
    ])
      expect((await doe('', body)).status).toBe(400);
    expect(await doe('', {})).toMatchObject({ status: 422, body: { reden: 'onbekende manier van intrekken' } });
    expect(await doe('', invoer)).toMatchObject({
      status: 200,
      body: { id: 'JA-1', ingetrokkenOp: '2027-02-22', weg: 'telefoon', kanaal: 'post' },
    });
    const brief = await doe('/brief');
    expect(brief).toMatchObject({ status: 200, body: { zaaknummer: '2027-000001', dagtekening: '2027-02-22' } });
    expect(brief.kop.get('cache-control')).toBe('no-store');
    expect(await doe('', invoer)).toMatchObject({ status: 409, body: { reden: 'dossier gesloten' } });
  });

  it('sluiten, heropenen en doorsturen (R-095, R-096): de reden als het niet kan, en de brief', async () => {
    const wie = await jasmijn();
    const doe = (pad: string, body?: unknown) => vraag('POST', `/aanvragen/JA-1${pad}`, wie, body);
    const einde = () => vraag('GET', '/aanvragen/JA-1/einde', wie);
    const lijst = () => vraag('GET', '/werkvoorraad/gesloten', wie);
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(await doe('/doorsturen', DOORSTURING)).toMatchObject({ status: 409, body: { reden: 'nog niet opgepakt' } });
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    expect(await einde()).toMatchObject({ status: 200, body: { sluitenKanNiet: null, heropenenKan: false } });

    expect((await doe('/sluiten-zonder-besluit', { reden: 'overleden', dag: '2027-02-22' })).status).toBe(400);
    expect(await doe('/sluiten-zonder-besluit', { reden: 'dubbel', andereZaak: '2027-999999' })).toMatchObject({
      status: 422,
      body: { reden: 'andere zaak niet gevonden' },
    });
    expect(await doe('/heropenen')).toMatchObject({ status: 409, body: { reden: 'zaak niet gesloten' } });
    expect(await doe('/sluiten-zonder-besluit', { reden: 'overleden' })).toMatchObject({
      status: 201,
      body: { id: 'JA-1', geslotenOp: '2027-02-22', reden: 'overleden', kanaal: null },
    });
    const dicht = await lijst();
    expect(dicht).toMatchObject({ status: 200, body: [{ id: 'JA-1', reden: 'overleden', geslotenOp: '2027-02-22' }] });
    expect(dicht.kop.get('cache-control')).toBe('no-store');
    expect(Object.keys((dicht.body as object[])[0] ?? {}).sort()).toEqual([...GESLOTEN_JEUGDZAAK_VELDEN].sort());
    // Dezelfde medewerker met een token van een andere gemeente ziet de gesloten zaak niet.
    const elders = await token('u-jasmijn', ['jeugdconsulent'], 'heuvelstad');
    expect(await vraag('GET', '/werkvoorraad/gesloten', elders)).toMatchObject({ status: 200, body: [] });
    expect(await vraag('GET', '/werkvoorraad', wie)).toMatchObject({ body: [] });
    expect(await doe('/heropenen')).toMatchObject({ status: 201, body: { id: 'JA-1', heropendOp: '2027-02-22' } });
    expect((await lijst()).body).toEqual([]);

    expect((await doe('/doorsturen', { ...DOORSTURING, aan: 'x' })).status).toBe(400);
    expect(await doe('/doorsturen', { ...DOORSTURING, soort: 'andere gemeente' })).toMatchObject({
      status: 422,
      body: { reden: 'woonplaats niet in een andere gemeente' },
    });
    expect(await doe('/doorsturen', DOORSTURING)).toMatchObject({
      status: 201,
      body: { id: 'JA-1', doorgestuurdOp: '2027-02-22', kanaal: 'post' },
    });
    const brief = await doe('/einde/brief');
    expect(brief).toMatchObject({ status: 200, body: { zaaknummer: '2027-000001', sluiting: null } });
    expect(brief.kop.get('cache-control')).toBe('no-store');
    expect((await lijst()).body).toEqual([]);
  });

  it('na een verwijzing: de toets met versie, het gezag opvragen, en een brief pas als er iets te versturen is (R-113, R-114)', async () => {
    const aanvraag = { ...jeugdaanvraag('JA-1'), weg: 'verwijzing', hulpvraag: null, aanvrager: null } as const;
    opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag }];
    opslag.personen = { 'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2018-05-01' } };
    opslag.verwijzingen = {
      'JA-1': {
        aanbieder: 'aanbieder-a',
        naamAanbieder: 'De Brug (synthetisch)',
        gezagsdragerBekend: false,
        referentie: 'DB-77',
        categorie: null,
        code: null,
        ingangsdatum: kalenderdatum('2027-02-15'),
        einddatum: null,
        omvang: null,
        budget: null,
        verwijzer: { type: 'huisarts', naam: null, code: '01234567' },
        commentaar: null,
      },
    };
    const wie = await jasmijn();
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    const pad = '/aanvragen/JA-1/verwijzing';
    expect(await vraag('GET', pad, wie)).toMatchObject({
      status: 200,
      body: { versie: 0, zaakkop: { aanvrager: null } },
    });
    const toets = { versie: 0, woonplaats: { uitkomst: 'in deze gemeente', grond: 'woonadres' }, contract: true };
    const na = await vraag('PUT', pad, wie, toets);
    expect(na).toMatchObject({ status: 200, body: { versie: 1, onbeantwoord: ['toets verwijzing'] } });
    expect(await vraag('PUT', pad, wie, toets)).toMatchObject({
      status: 409,
      body: { reden: 'beoordeling veranderd' },
    });
    expect(await vraag('PUT', pad, wie, { ...toets, versie: 1, contractToelichting: 'x'.repeat(2001) })).toMatchObject({
      status: 422,
      body: { reden: 'toelichting te lang' },
    });
    expect((await vraag('PUT', pad, wie, { ...toets, hulpNodig: true })).status).toBe(400);
    expect(await vraag('POST', '/aanvragen/JA-1/gezag', wie)).toMatchObject({
      status: 200,
      body: { id: 'JA-1', uitkomst: 'bron niet bereikbaar' },
    });
    expect((await vraag('POST', '/aanvragen/JA-1/besluit/brief/p-ouder', wie)).status).toBe(409);
    expect((await vraag('POST', '/aanvragen/JA-1/besluit/brief/p%20ouder', wie)).status).toBe(400);
  });

  it('bij een aanvraag van een ouder is er geen toets van een verwijzing', async () => {
    const wie = await jasmijn();
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    expect((await vraag('GET', '/aanvragen/JA-1/verwijzing', wie)).status).toBe(404);
    for (const [methode, pad, body] of [
      ['PUT', '/verwijzing', { versie: 0 }],
      ['POST', '/gezag', undefined],
      ['POST', '/besluit/brief/p-ouder', undefined],
    ] as const) {
      expect(await vraag(methode, `/aanvragen/JA-1${pad}`, wie, body)).toMatchObject({
        status: 409,
        body: { reden: 'geen zaak na een verwijzing' },
      });
    }
  });

  it('verzoeken zonder zaak: alleen de teamleider, met vier velden (R-110)', async () => {
    const rij = { naamAanbieder: 'De Brug', referentie: 'DB-78', reden: 'kind onbekend' } as const;
    opslag.verzoekenZonderZaak = [{ ...rij, bericht: 'JO-1', ontvangenOp: NU }];
    expect(await vraag('GET', '/verzoeken-zonder-zaak', await joost())).toMatchObject({
      status: 200,
      body: [{ ontvangenOp: '2027-02-22', aanbieder: 'De Brug', referentie: 'DB-78', reden: 'kind onbekend' }],
    });
    for (const rol of ['jeugdconsulent', 'jeugdbesluitvormer', 'teamleider']) {
      expect((await vraag('GET', '/verzoeken-zonder-zaak', await token('u-joost', [rol]))).status).toBe(403);
    }
  });

  it('een document: toevoegen, ophalen als bijlage en vrijgeven', async () => {
    const wie = await jasmijn();
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    await vraag('POST', '/aanvragen/JA-1/oppakken', wie);
    const pad = '/aanvragen/JA-1/documenten';
    expect(await vraag('POST', pad, wie, { soort: 'ander stuk', inhoud: PDF })).toMatchObject({
      status: 201,
      body: { id: 'JD-1', soort: 'ander stuk', vrijgegevenOp: null },
    });
    const bijlage = await fetch(`${basis}/jeugd${pad}/JD-1`, { headers: { authorization: `Bearer ${wie}` } });
    expect(bijlage.headers.get('content-disposition')).toBe('attachment; filename="document-JD-1.pdf"');
    expect(Buffer.from(await bijlage.arrayBuffer()).toString('base64')).toBe(PDF);
    expect(await vraag('POST', `${pad}/JD-1/vrijgeven`, wie)).toMatchObject({
      status: 200,
      body: { vrijgegevenOp: NU },
    });
    expect(await vraag('POST', `${pad}/JD-1/vrijgeven`, wie)).toMatchObject({
      status: 409,
      body: { reden: 'al vrijgegeven' },
    });
    expect(await vraag('POST', pad, wie, { inhoud: PDF })).toMatchObject({
      status: 422,
      body: { reden: 'soort ontbreekt' },
    });
    for (const body of [{ soort: 'ander stuk' }, { soort: 'ander stuk', inhoud: '%' }, { inhoud: PDF, naam: 'x' }]) {
      expect((await vraag('POST', pad, wie, body)).status).toBe(400);
    }
    // Groter dan 5 MB, maar binnen de 7 MB die deze route mag lezen: 422 met de reden, geen 413.
    const teGroot = Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(5 * 1024 * 1024)]).toString('base64');
    expect(await vraag('POST', pad, wie, { soort: 'ander stuk', inhoud: teGroot })).toMatchObject({
      status: 422,
      body: { reden: 'het document is groter dan 5 MB' },
    });
  });

  it.each([{ van: null }, { van: null, naar: ' ' }])('zonder consulent: 422 met de reden (%j)', async (body) => {
    expect(await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), body)).toMatchObject({
      status: 422,
      body: { reden: 'consulent ontbreekt' },
    });
  });

  it.each([
    [{ naar: 'u-jelle' }],
    [{ van: null, naar: 'x'.repeat(65) }],
    [{ van: null, naar: 'u-jelle', team: 'ander' }],
    [{ van: null, naar: 'u-jelle', toelichting: 'x'.repeat(2001) }],
  ])('een vormfout: 400 zonder auditregel (%j)', async (body) => {
    expect((await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), body)).status).toBe(400);
    expect(opslag.audit).toEqual([]);
  });

  it('een bezette aanvraag: 503 met Retry-After', async () => {
    opslag.bezet = true;
    const antwoord = await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    expect(antwoord.status).toBe(503);
    expect(antwoord.kop.get('retry-after')).toBe('2');
  });
});

describe('elke route met elke rol (V-J21, V-J23)', () => {
  it.each(ROUTES)('%s %s zonder token: 401', async (methode, pad, body) => {
    expect((await vraag(methode, pad, undefined, body)).status).toBe(401);
  });

  it.each(ROUTES)('%s %s voor een inwoner: 403, zonder auditregel', async (methode, pad, body) => {
    expect((await vraag(methode, pad, await token('u-kees', ['inwoner']), body)).status).toBe(403);
    expect(opslag.audit).toEqual([]);
  });

  const WMO = [['consulent'], ['teamleider'], ['toetser'], ['besluitvormer'], ['beheerder']];

  it.each(WMO)('met alleen de rol %s: de lijsten 403', async (rol) => {
    for (const pad of ['/werkvoorraad', '/teams', '/mijn-teams', '/besluiten', '/verzoeken-zonder-zaak']) {
      expect((await vraag('GET', pad, await token('u-jasmijn', [rol]))).status).toBe(403);
    }
    expect((await vraag('POST', '/teams/jeugd/overdragen', await token('u-joost', [rol]), OVERDRACHT)).status).toBe(
      403,
    );
    expect(opslag.audit).toEqual([]);
  });

  it('de lijsten in een andere gemeente zijn leeg, en overdragen geeft 404 met een auditregel daar', async () => {
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    const vanaf = opslag.audit.length;
    opslag.verzoekenZonderZaak = [
      {
        bericht: 'JO-1',
        ontvangenOp: NU,
        naamAanbieder: 'De Brug (synthetisch)',
        referentie: 'DB-1',
        reden: 'kind onbekend',
      },
    ];
    for (const [pad, sub, rol] of [
      ['/werkvoorraad', 'u-jasmijn', 'jeugdconsulent'],
      ['/verzoeken-zonder-zaak', 'u-joost', 'jeugdteamleider'],
      ['/teams', 'u-joost', 'jeugdteamleider'],
      ['/mijn-teams', 'u-joost', 'jeugdteamleider'],
      ['/besluiten', 'u-jamila', 'jeugdbesluitvormer'],
    ] as const) {
      expect(await vraag('GET', pad, await token(sub, [rol], 'heuvelstad'))).toMatchObject({ status: 200, body: [] });
    }
    expect(opslag.audit).toHaveLength(vanaf);
    const elders = await token('u-joost', ['jeugdteamleider'], 'heuvelstad');
    expect((await vraag('POST', '/teams/jeugd/overdragen', elders, OVERDRACHT)).status).toBe(404);
    expect(opslag.audit.slice(vanaf).map((a) => [a.gemeente, a.regel.objectId])).toEqual([['heuvelstad', 'jeugd']]);
    expect(opslag.toewijzingen).toHaveLength(1);
  });

  it.each([
    ...WMO.map(([rol]) => [rol, 'vlietdorp']),
    ['jeugdbesluitvormer', 'vlietdorp'],
    ['jeugdconsulent', 'heuvelstad'],
    ['jeugdteamleider', 'heuvelstad'],
  ])('%s in %s: op een nummer precies het antwoord van een nummer dat niet bestaat', async (rol, realm) => {
    await vraag('POST', '/aanvragen/JA-1/toewijzen', await joost(), EERSTE);
    const wie = await token('u-jasmijn', [rol ?? ''], realm);
    for (const [methode, pad, body] of OP_EEN_AANVRAAG) {
      const vanaf = opslag.audit.length;
      const bestaat = await vraag(methode, `/aanvragen/JA-1${pad}`, wie, body);
      const bestaatNiet = await vraag(methode, `/aanvragen/JA-9${pad}`, wie, body);
      expect(bestaat.status).toBe(404);
      expect(bestaat.body).toEqual(bestaatNiet.body);
      expect(opslag.audit.slice(vanaf).map((a) => [a.gemeente, a.regel.objectId])).toEqual([
        [realm, 'JA-1'],
        [realm, 'JA-9'],
      ]);
    }
    expect(opslag.toewijzingen).toHaveLength(1);
    expect([opslag.uitkomsten, opslag.blokkades, opslag.beoordelingen, opslag.documenten]).toEqual([[], [], [], []]);
  });

  it.each([
    ...WMO.map(([rol]) => [rol, 'vlietdorp']),
    ['jeugdconsulent', 'vlietdorp'],
    ['jeugdteamleider', 'vlietdorp'],
    ['jeugdbesluitvormer', 'heuvelstad'],
  ])('%s in %s: een aangeboden besluit bestaat niet, met één auditregel per poging', async (rol, realm) => {
    const actor = 'u-jasmijn';
    opslag.aanbiedingen = [
      {
        aanvraag: 'JA-1',
        concept: 1,
        beoordeling: 1,
        ondertekening: null,
        aanbod: null,
        artikelVerordening: null,
        actor,
        tijdstip: NU,
      },
    ];
    const wie = await token('u-ander', [rol ?? ''], realm);
    for (const [methode, pad, body] of [
      ['GET', '', undefined],
      ['POST', '/vaststellen', { versie: 1, beoordelingsversie: 1 }],
      ['POST', '/terugsturen', { versie: 1, beoordelingsversie: 1, reden: 'x' }],
    ] as const) {
      const vanaf = opslag.audit.length;
      const bestaat = await vraag(methode, `/besluiten/JA-1${pad}`, wie, body);
      const bestaatNiet = await vraag(methode, `/besluiten/JA-9${pad}`, wie, body);
      expect(bestaat.status).toBe(404);
      expect(bestaat.body).toEqual(bestaatNiet.body);
      expect(opslag.audit.slice(vanaf).map((a) => a.regel.objectId)).toEqual(['JA-1', 'JA-9']);
    }
    expect([opslag.besluiten, opslag.terugsturingen]).toEqual([[], []]);
  });

  it('een nummer met andere tekens: 400', async () => {
    expect((await vraag('GET', '/aanvragen/JA%201', await jasmijn())).status).toBe(400);
  });
});

// Waar ligt het werk (R-084, ADR-0053): dezelfde opzet als stappen.controller.test.ts van de Wmo.
describe('waar het werk ligt, over HTTP', () => {
  const OVERZICHT = '/teams/stappen';
  const EEN_DAG = { peildatum: '2027-02-22', terugblikVanaf: '2026-11-23' };
  const TOEWIJZEN = '/teams/jeugd/stappen/toewijzen';
  const dag = { zaaknummer: expect.any(String) as string, dagen: expect.any(Number) as number };

  it('geeft Joost de stappen van zijn team, zonder te bewaren', async () => {
    const { status, body, kop } = await vraag('GET', OVERZICHT, await joost());
    expect([status, kop.get('cache-control')]).toEqual([200, 'no-store']);
    expect(body).toMatchObject({ teams: [{ id: 'jeugd', naam: 'Team Jeugd' }] });
    const lijst = await vraag('GET', TOEWIJZEN, await joost());
    expect(lijst).toMatchObject({ status: 200, body: { stap: 'toewijzen', zaken: [dag] } });
  });

  it.each([OVERZICHT, TOEWIJZEN])('%s: zonder token 401, een andere rol 403, en geen auditregel', async (pad) => {
    expect((await vraag('GET', pad)).status).toBe(401);
    for (const rol of ['jeugdconsulent', 'jeugdbesluitvormer', 'teamleider', 'inkomensteamleider', 'beheerder']) {
      expect((await vraag('GET', pad, await token('u-joost', [rol]))).status).toBe(403);
    }
    expect(opslag.audit).toEqual([]);
  });

  it('dezelfde gebruiker in een andere gemeente ziet geen team van deze gemeente', async () => {
    const { status, body } = await vraag('GET', OVERZICHT, await token('u-joost', ['jeugdteamleider'], 'heuvelstad'));
    expect([status, body]).toEqual([200, { ...EEN_DAG, teams: [] }]);
    expect(opslag.audit).toEqual([]);
  });

  it('een ander team en een andere gemeente geven allebei 404, met een auditregel in de eigen gemeente', async () => {
    const elders = await vraag('GET', '/teams/jeugd-2/stappen/toewijzen', await joost());
    const andereGemeente = await vraag('GET', TOEWIJZEN, await token('u-joost', ['jeugdteamleider'], 'heuvelstad'));
    expect([elders.status, andereGemeente.status]).toEqual([404, 404]);
    expect(elders.body).toEqual(andereGemeente.body);
    expect(opslag.audit).toMatchObject([
      { gemeente: 'vlietdorp', regel: { objecttype: 'team', objectId: 'jeugd-2' } },
      { gemeente: 'heuvelstad', regel: { objecttype: 'team', objectId: 'jeugd' } },
    ]);
  });

  it('een stap die Jeugd niet heeft, is 400', async () => {
    for (const stap of ['onderzoek', 'betalen', 'x']) {
      expect((await vraag('GET', `/teams/jeugd/stappen/${stap}`, await joost())).status).toBe(400);
    }
    expect(opslag.audit).toEqual([]);
  });
});
