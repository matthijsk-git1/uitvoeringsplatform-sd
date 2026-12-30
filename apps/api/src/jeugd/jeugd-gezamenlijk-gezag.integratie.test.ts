import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import type { Schema } from '../database/schema.js';
import { leesKennisgeverConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { Kennisgever, type Kennisgevingopslag, type Mail } from '../kennisgeving/application/kennisgever.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import { TESTINWONERS, TESTKINDEREN } from '../personen/adapters/testinwoners.js';
import { beheerdatabase, laatGezagsbronZeggen, TESTTEAM_JEUGD, zetJeugdteam } from '../testhulp/jeugd.testhulp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { JeugdkennisgevingOpslag } from './adapters/database/jeugdkennisgeving-opslag.js';

// Van portaal tot werkplek en terug, met gezamenlijk gezag, tegen de echte Keycloak, database en objectopslag (job omgeving;
// R-037 tot en met R-043 en R-047 van jeugd). Edwina en Ewald hebben samen het gezag over Esmee; Edwina vraagt aan. Eigen aanvraag per
// run; de kennisgever draait met zijn eigen rol en een mailer die alleen onthoudt; het lidmaatschap van het gedeelde Jeugdteam gaat er na afloop alleen af als deze run het maakte (LES-0011).
const log: string[] = [];
const vang = (...delen: unknown[]) => void log.push(delen.map(String).join(' '));
const vanger: LoggerService = { log: vang, error: vang, warn: vang, debug: vang, verbose: vang };
const KIND = TESTKINDEREN.esmee.persoonslijst;
const LEDEN = [
  ['joost', 'jeugdteamleider'],
  ['jasmijn', 'jeugdconsulent'],
] as const;
const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch MERKWOORD');

let beheer: Kysely<Schema>;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
let aanvraag: string;
let kennisgeverDatabases: GemeenteDatabases;
const toegevoegd: string[] = [];

const idVan = (naam: string): string => gebruikers[naam]?.id ?? '';

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  await zetJeugdteam(beheer);
  await laatGezagsbronZeggen(beheer, KIND);
  gebruikers = await meldAan([
    ['vlietdorp', 'edwina'],
    ['vlietdorp', 'ewald'],
    ['vlietdorp', 'joost'],
    ['vlietdorp', 'jasmijn'],
    ['vlietdorp', 'jamila'],
  ]);
  for (const [naam, rol] of LEDEN) {
    const nieuw = await beheer
      .insertInto('teamlid')
      .values({ team: TESTTEAM_JEUGD, medewerker: idVan(naam), rol })
      .onConflict((c) => c.doNothing())
      .returning('medewerker')
      .executeTakeFirst();
    if (nieuw) toegevoegd.push(nieuw.medewerker);
  }
  kennisgeverDatabases = new GemeenteDatabases(leesKennisgeverConfiguratie(process.env));
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: vanger });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await kennisgeverDatabases?.onModuleDestroy();
  if (beheer) await laatGezagsbronZeggen(beheer, KIND);
  if (toegevoegd.length > 0) {
    await beheer
      .deleteFrom('teamlid')
      .where('team', '=', TESTTEAM_JEUGD)
      .where('medewerker', 'in', toegevoegd)
      .execute();
  }
  await beheer?.destroy();
});

const haal = (methode: string, pad: string, gebruiker: string, body?: unknown): Promise<Response> =>
  fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

async function vraag(methode: string, pad: string, gebruiker: string, body?: unknown) {
  const antwoord = await haal(methode, pad, gebruiker, body);
  return { status: antwoord.status, body: (await antwoord.json()) as unknown };
}

/** De opslag van de kennisgever, die de auditregel van dit bericht één keer niet kan schrijven: de mail is dan al weg. */
class EersteVastleggingMislukt extends JeugdkennisgevingOpslag {
  mislukt = false;

  constructor(
    private readonly bericht: string | undefined,
    ...rest: ConstructorParameters<typeof JeugdkennisgevingOpslag>
  ) {
    super(...rest);
  }

  override metSlot<T>(gemeente: GemeenteId, bericht: string, werk: (opslag: Kennisgevingopslag) => Promise<T>) {
    return super.metSlot(gemeente, bericht, (opslag) =>
      werk({
        ...opslag,
        schrijfAudit: async (regel) => {
          if (bericht === this.bericht && !this.mislukt) {
            this.mislukt = true;
            throw new Error('synthetisch: de verbinding viel weg');
          }
          await opslag.schrijfAudit(regel);
        },
      }),
    );
  }
}

/** Rondes van één kennisgever met de rol kennisgever_vlietdorp; elke ronde geeft de mails aan dit adres. */
function kennisgeverVoor(adres: string, nietMeteenVastgelegd?: string): () => Promise<Mail[]> {
  const mails: Mail[] = [];
  const kennisgever = new Kennisgever(
    [
      new EersteVastleggingMislukt(
        nietMeteenVastgelegd,
        kennisgeverDatabases,
        kiesGezagsbron({ GEZAGSBRON: 'nagebootst' }, kennisgeverDatabases),
        randomUUID,
      ),
    ],
    { verstuur: async (mail) => void mails.push(mail) },
    () => 'Vlietdorp',
    'https://portaal.example',
  );
  return async () => {
    await kennisgever.ronde(parseGemeente('vlietdorp', ['vlietdorp']), new Date().toISOString());
    return mails.splice(0).filter((mail) => mail.aan === adres);
  };
}

const kennisgeverRonde = (adres: string): Promise<Mail[]> => kennisgeverVoor(adres)();

const eigenBerichten = async () =>
  (
    (await vraag('GET', '/portaal/berichten', 'edwina')).body as { id: string; aanvraag?: string; soort: string }[]
  ).filter((b) => b.aanvraag === aanvraag);

const zaak = (pad = '') => `/jeugd/aanvragen/${aanvraag}${pad}`;
const eigen = (pad = '') => `/portaal/jeugd/aanvragen/${aanvraag}${pad}`;

describe('jeugdhulp met gezamenlijk gezag, van portaal tot werkplek en terug', () => {
  it('Edwina vraagt aan; Ewald mag dat ook, maar ziet haar aanvraag niet', async () => {
    const kinderen = await vraag('GET', '/portaal/jeugd/kinderen', 'edwina');
    expect(kinderen).toMatchObject({ status: 200, body: [{ voornaam: 'Esmee' }] });
    expect(await vraag('GET', '/portaal/jeugd/kinderen', 'ewald')).toMatchObject({
      status: 200,
      body: [{ voornaam: 'Esmee' }],
    });
    const ingediend = await vraag('POST', '/portaal/jeugd/aanvragen', 'edwina', {
      kind: (kinderen.body as { sleutel: string }[])[0]?.sleutel,
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: 'Synthetische hulpvraag MERKWOORD',
      instemmingPortaal: true,
    });
    expect(ingediend.status).toBe(201);
    aanvraag = (ingediend.body as { id: string }).id;
    expect((await vraag('GET', eigen(), 'edwina')).status).toBe(200);
    expect((await vraag('GET', eigen(), 'ewald')).status).toBe(404);
  });

  it('Jasmijn ziet dat de andere ouder nog moet worden gevraagd, en legt pas na het oppakken iets vast', async () => {
    const toewijzen = { van: null, naar: idVan('jasmijn') };
    expect((await vraag('POST', zaak('/toewijzen'), 'joost', toewijzen)).status).toBe(200);
    const uitkomst = { uitkomst: 'geen bezwaar gebleken', dag: '2026-12-01', manier: 'telefoon' };
    expect(await vraag('POST', zaak('/andere-ouder'), 'jasmijn', uitkomst)).toMatchObject({
      status: 409,
      body: { reden: 'nog niet opgepakt' },
    });
    expect((await vraag('POST', zaak('/oppakken'), 'jasmijn', {})).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: {
        gezag: { antwoord: 'gezamenlijk ouderlijk gezag' },
        andereOuder: { nodig: true, houdtTegen: expect.any(String), uitkomsten: [] },
        blokkade: null,
      },
    });
  });

  it('"niet bereikt" geeft een taak, "geen bezwaar gebleken" haalt haar weg; een dag van vóór de aanvraag telt niet', async () => {
    const vandaag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
    const leg = (wie: string, uitkomst: string, dag = vandaag) =>
      vraag('POST', zaak('/andere-ouder'), wie, { uitkomst, dag, manier: 'telefoon' });
    expect((await leg('joost', 'geen bezwaar gebleken')).status).toBe(404);
    expect(await leg('jasmijn', 'geen bezwaar gebleken', '2020-01-01')).toMatchObject({
      status: 422,
      body: { reden: 'dag voor de aanvraag' },
    });
    expect((await leg('jasmijn', 'niet bereikt')).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({ body: { taken: ['andere ouder'] } });
    expect((await leg('jasmijn', 'geen bezwaar gebleken')).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: { andereOuder: { houdtTegen: null, uitkomsten: [{ dag: vandaag }, { dag: vandaag }] }, taken: [] },
    });
  });

  it('een beoordeling blijft in de werkplek; een document ziet Edwina pas na het vrijgeven', async () => {
    const beoordeling = { versie: 0, hulpvraag: 'Synthetisch MERKWOORD' };
    expect(await vraag('PUT', zaak('/beoordeling'), 'jasmijn', beoordeling)).toMatchObject({
      status: 200,
      body: { versie: 1 },
    });
    expect(await vraag('PUT', zaak('/beoordeling'), 'jasmijn', beoordeling)).toMatchObject({
      status: 409,
      body: { reden: 'beoordeling veranderd' },
    });
    expect((await vraag('GET', zaak('/beoordeling'), 'edwina')).status).toBe(403);

    const document = { soort: 'informatie van school', inhoud: Buffer.from(PDF).toString('base64') };
    const bewaard = await vraag('POST', zaak('/documenten'), 'jasmijn', document);
    expect(bewaard.status).toBe(201);
    const { id } = bewaard.body as { id: string };
    expect(await vraag('GET', eigen('/documenten'), 'edwina')).toEqual({ status: 200, body: [] });
    expect((await vraag('GET', eigen(`/documenten/${id}`), 'edwina')).status).toBe(404);

    expect((await vraag('POST', zaak(`/documenten/${id}/vrijgeven`), 'jasmijn', {})).status).toBe(200);
    expect(await vraag('GET', eigen('/documenten'), 'edwina')).toMatchObject({ body: [{ id }] });
    const inhoud = await haal('GET', eigen(`/documenten/${id}`), 'edwina');
    expect(inhoud.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(new Uint8Array(await inhoud.arrayBuffer())).toEqual(PDF);
    expect((await vraag('GET', eigen(`/documenten/${id}`), 'ewald')).status).toBe(404);
  });

  /** De regels van jeugdhulp in "Wie zag mijn gegevens" van deze ouder. */
  const wieZag = async (ouder: string) => {
    const { status, body } = await vraag('GET', '/portaal/raadplegingen', ouder);
    expect(status).toBe(200);
    return (body as Record<string, unknown>[]).filter((regel) => 'jeugdaanvraagdatum' in regel);
  };

  it('Edwina ziet in "Wie zag mijn gegevens" wat Joost en Jasmijn deden; Ewald ziet niets, ook al heeft hij gezag (V-J26)', async () => {
    const regels = await wieZag('edwina');
    const vandaag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
    expect(regels.map((r) => [r['rol'], r['wat']])).toEqual(
      expect.arrayContaining([
        ['jeugdteamleider', 'vastgelegd'],
        ['jeugdconsulent', 'bekeken'],
        ['jeugdconsulent', 'vastgelegd'],
      ]),
    );
    expect(regels[0]).toMatchObject({ datum: vandaag, jeugdaanvraagdatum: vandaag, voornaam: 'Esmee' });
    const tekst = JSON.stringify(regels);
    for (const verboden of [idVan('joost'), idVan('jasmijn'), idVan('ewald'), aanvraag, 'MERKWOORD', 'Ewald'])
      expect(tekst).not.toContain(verboden);
    expect(await wieZag('ewald')).toEqual([]);
  });

  it('een blokkade sluit Edwina meteen af, ook van het document; Ewald houdt zijn eigen toegang (V-J6)', async () => {
    const blokkade = { reden: 'uitspraak nog niet in de bron' };
    expect((await vraag('POST', zaak('/blokkade'), 'jasmijn', blokkade)).status).toBe(200);
    for (const pad of [eigen(), eigen('/documenten')]) expect((await vraag('GET', pad, 'edwina')).status).toBe(404);
    expect(await vraag('GET', '/portaal/jeugd/kinderen', 'edwina')).toEqual({ status: 200, body: [] });
    expect(await wieZag('edwina')).toEqual([]);
    expect(await vraag('GET', '/portaal/jeugd/kinderen', 'ewald')).toMatchObject({ body: [{ voornaam: 'Esmee' }] });
    expect((await vraag('POST', zaak('/blokkade/opheffen'), 'jasmijn', {})).status).toBe(200);
    expect((await vraag('GET', eigen(), 'edwina')).status).toBe(200);
  });

  it('een ontvangstbevestiging staat bij de berichten van Edwina, en de kennisgever mailt haar daarover, precies één keer', async () => {
    const adres = `edwina.${randomUUID()}@example.org`;
    expect((await vraag('PUT', '/portaal/kennisgeving', 'edwina', { adres, wilKennisgeving: true })).status).toBe(200);
    const [bericht] = await eigenBerichten();
    expect(bericht).toMatchObject({ soort: 'ontvangstbevestiging', domein: 'jeugd' });
    const gezagstoetsen = () =>
      beheer
        .selectFrom('jeugdbevoegdheid')
        .select(['handeling', 'uitkomst'])
        .where('aanvraag', '=', aanvraag)
        .where('handeling', '=', 'mailen')
        .execute();

    // De mail gaat weg, maar het vastleggen lukt de eerste keer niet: dan is er ook geen gezagstoets bewaard.
    const ronde = kennisgeverVoor(adres, bericht?.id);
    const deze = (await ronde()).filter((mail) => mail.tekst.includes(`/berichten/${bericht?.id}`));
    expect(deze).toHaveLength(1);
    expect(deze[0]?.tekst).not.toMatch(/Esmee|MERKWOORD|jeugd/i);
    expect(await gezagstoetsen()).toEqual([]);

    // De volgende ronde legt alles alsnog vast, zonder tweede mail (R-039: de toets hoort bij de mail).
    expect(await ronde()).toEqual([]);
    expect(await gezagstoetsen()).toEqual([{ handeling: 'mailen', uitkomst: 'bevoegd' }]);
    expect(await kennisgeverRonde(adres)).toEqual([]);
    expect(await gezagstoetsen()).toHaveLength(1);
  });

  it('Jasmijn legt de woonplaats vast, bereidt voor en biedt aan; alleen Jamila stelt vast (V-J13, V-J14)', async () => {
    const beoordeling = Object.fromEntries(
      ['hulpvraag', 'problemen', 'nodigeHulp', 'eigenMogelijkheden', 'andereWet', 'betrokkenheidKind'].map((veld) => [
        veld,
        'Synthetisch MERKWOORD',
      ]),
    );
    const beoordeeld = { ...beoordeling, versie: 1, verantwoordelijke: 'jeugdprofessional' };
    expect((await vraag('PUT', zaak('/beoordeling'), 'jasmijn', beoordeeld)).status).toBe(200);
    const concept = {
      versie: 0,
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch MERKWOORD',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    };
    expect(await vraag('PUT', zaak('/besluit'), 'jasmijn', concept)).toMatchObject({ status: 200 });
    const aanbieden = () => vraag('POST', zaak('/besluit/aanbieden'), 'jasmijn', { versie: 1 });
    // Zonder woonplaats kan het niet (R-047).
    expect(await aanbieden()).toMatchObject({ status: 422, body: { reden: 'woonplaats niet vastgelegd' } });
    const woonplaats = { uitkomst: 'in deze gemeente', grond: 'woonadres' };
    expect((await vraag('POST', zaak('/woonplaats'), 'jasmijn', woonplaats)).status).toBe(200);
    expect((await aanbieden()).status).toBe(200);

    const besluit = `/jeugd/besluiten/${aanvraag}`;
    expect(await vraag('GET', besluit, 'jamila')).toMatchObject({ body: { versie: 1, beoordelingsversie: 2 } });
    const gezien = { versie: 1, beoordelingsversie: 2 };
    expect((await vraag('POST', `${besluit}/vaststellen`, 'jasmijn', gezien)).status).toBe(404);
    expect((await vraag('GET', '/jeugd/besluiten', 'jasmijn')).status).toBe(403);
    expect((await vraag('GET', '/besluiten', 'jamila')).status).toBe(403);
    expect(await vraag('GET', '/jeugd/besluiten', 'jamila')).toMatchObject({
      body: expect.arrayContaining([expect.objectContaining({ id: aanvraag })]),
    });
    expect((await vraag('POST', `${besluit}/vaststellen`, 'jamila', gezien)).status).toBe(200);
    expect((await vraag('POST', `${besluit}/vaststellen`, 'jamila', gezien)).status).toBe(409);

    const bericht = (await eigenBerichten()).find((b) => b.soort === 'besluit');
    expect(await vraag('GET', `/portaal/berichten/${bericht?.id}`, 'edwina')).toMatchObject({ status: 200 });
    expect((await vraag('GET', `/portaal/berichten/${bericht?.id}`, 'ewald')).status).toBe(404);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: {
        taken: ['bekendmaking aan de andere ouder'],
        // R-044: het besluit maakte in dezelfde transactie de toewijzing; Edwina deelt haar adres met Esmee.
        toewijzing: { redenNietViaBerichtenverkeer: null, berichten: [{ aanleiding: 'bekendmaking' }] },
      },
    });
  });

  it('eindigt het gezag van Edwina voor de mail, dan gaat er geen mail en krijgt Jasmijn een taak (V-J15)', async () => {
    const adres = `edwina.${randomUUID()}@example.org`;
    expect((await vraag('PUT', '/portaal/kennisgeving', 'edwina', { adres, wilKennisgeving: true })).status).toBe(200);
    const bericht = (await eigenBerichten()).find((b) => b.soort === 'besluit');
    await laatGezagsbronZeggen(beheer, KIND, {
      antwoord: 'eenhoofdig ouderlijk gezag',
      gezagsdragers: [TESTINWONERS.ewald.persoonslijst],
    });
    expect(await kennisgeverRonde(adres)).toEqual([]);
    expect((await vraag('GET', `/portaal/berichten/${bericht?.id}`, 'edwina')).status).toBe(404);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: { taken: ['bevoegdheid veranderd', 'bekendmaking aan de andere ouder'] },
    });
    // Ook als het gezag terug is, gaat die mail niet alsnog.
    await laatGezagsbronZeggen(beheer, KIND);
    expect(await kennisgeverRonde(adres)).toEqual([]);
    const afgesloten = { taak: 'bevoegdheid veranderd' };
    expect((await vraag('POST', zaak('/taken/afhandelen'), 'jasmijn', afgesloten)).status).toBe(200);
    expect(await vraag('GET', zaak(), 'jasmijn')).toMatchObject({
      body: { taken: ['bekendmaking aan de andere ouder'] },
    });
  });

  it('geen BSN en geen inhoud in de log (JG-I9)', () => {
    const { edwina, ewald } = TESTINWONERS;
    for (const geheim of ['MERKWOORD', edwina.bsn, ewald.bsn, TESTKINDEREN.esmee.bsn]) {
      expect(log.join('\n')).not.toContain(geheim);
    }
  });
});
