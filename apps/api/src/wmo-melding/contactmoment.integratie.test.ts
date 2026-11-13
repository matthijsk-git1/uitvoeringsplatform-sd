import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// Contactmomenten tegen de echte Keycloak en database (job omgeving; R-019, R-VB2). Anoniem en aan Sam
// gekoppeld vastleggen, registreren als melding met de meldingsdatum van het contactmoment, en de negatieve
// tests uit security.md. Sam bestaat als persoon zodra hij één keer in het portaal meldde.

const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const BSN_SAM = '111111111';

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

async function vraag(methode: string, pad: string, gebruiker?: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: methode,
    headers: {
      ...(gebruiker ? { authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const contact = (extra: Record<string, unknown> = {}) => ({
  kanaal: 'telefoon',
  onderwerp: 'algemene voorziening',
  ...extra,
});

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'sam'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
  // Sam wordt een bekende persoon van Vlietdorp.
  const gemeld = await vraag('POST', '/portaal/meldingen', 'sam', {
    hulpvraag: 'Synthetische hulpvraag',
    melding: { voor: 'zichzelf' },
  });
  expect(gemeld.status).toBe(201);
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

describe('contactmomenten (R-019, GC-033 t/m GC-035)', () => {
  it('zonder token 401; een inwoner 403; een onbekend kanaal 422; een onbekend BSN 422', async () => {
    expect((await vraag('POST', '/contactmomenten', undefined, contact())).status).toBe(401);
    expect((await vraag('POST', '/contactmomenten', 'sam', contact())).status).toBe(403);
    expect((await vraag('POST', '/contactmomenten', 'fatima', contact({ kanaal: 'brief' }))).status).toBe(422);
    expect((await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: '999999990' }))).status).toBe(422);
  });

  it('eigen gemeente: fatima legt vast met een BSN dat Vlietdorp niet kent: 422 en één auditregel in Vlietdorp, zonder het BSN', async () => {
    // Het bewust geaccepteerde orakel (ADR-0032, dreigingsmodel CM1): de weigering blijft traceerbaar. De
    // test kijkt alleen naar de regels die deze run toevoegt, op hun eigen sleutels (LES-0011).
    const fatima = sub('fatima');
    const ONBEKEND = '999999990';
    const vanFatima = async () => ({
      contactmomenten: await databases
        .voor(vlietdorp)
        .selectFrom('contactmoment')
        .select('id')
        .where('vastgelegd_door', '=', fatima)
        .execute(),
      audit: await databases
        .voor(vlietdorp)
        .selectFrom('audit')
        .select(['id', 'actor', 'actortype', 'handeling', 'objecttype', 'object_id', 'doel', 'gemeente'])
        .where('actor', '=', fatima)
        .orderBy('id')
        .execute(),
      personen: await databases
        .voor(vlietdorp)
        .selectFrom('persoon')
        .select('id')
        .where('bsn', '=', ONBEKEND)
        .execute(),
    });
    const voor = await vanFatima();

    const antwoord = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: ONBEKEND }));

    expect(antwoord.status).toBe(422);
    const tekst = await antwoord.text();
    expect(tekst).toContain('de gemeente kent deze persoon niet');
    expect(tekst).not.toContain(ONBEKEND);
    const na = await vanFatima();
    expect(na.contactmomenten).toEqual(voor.contactmomenten);
    expect(na.personen).toEqual([]);
    const nieuw = na.audit.filter((r) => !voor.audit.some((v) => v.id === r.id));
    expect(
      nieuw.map((r) => ({
        actor: r.actor,
        actortype: r.actortype,
        handeling: r.handeling,
        objecttype: r.objecttype,
        doel: r.doel,
        gemeente: r.gemeente,
      })),
    ).toEqual([
      {
        actor: fatima,
        actortype: 'medewerker',
        handeling: 'contactmoment vastleggen geweigerd',
        objecttype: 'contactmoment',
        doel: 'contact vastleggen',
        gemeente: 'vlietdorp',
      },
    ]);
    // Het BSN staat nooit in een auditregel (ADR-0024); de regel noemt een ID dat geen contactmoment werd.
    expect(nieuw.map((r) => r.object_id)).not.toContain(ONBEKEND);
    expect(na.contactmomenten.map((k) => k.id)).not.toContain(nieuw[0]?.object_id);
  });

  it('anoniem: 201, een contactmoment zonder persoon en zonder auditregel; geen melding', async () => {
    const antwoord = await vraag('POST', '/contactmomenten', 'fatima', contact());
    expect(antwoord.status).toBe(201);
    const k = (await antwoord.json()) as { id: string; soort: string; aanPersoon: boolean };
    expect(k).toMatchObject({ soort: 'contactmoment', aanPersoon: false });

    const rij = await databases
      .voor(vlietdorp)
      .selectFrom('contactmoment')
      .selectAll()
      .where('id', '=', k.id)
      .executeTakeFirstOrThrow();
    expect(rij.persoon).toBeNull();
    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select('id')
      .where('object_id', '=', k.id)
      .execute();
    expect(audit).toEqual([]);
    expect((await vraag('POST', `/contactmomenten/${k.id}/melding`, 'daan')).status).toBe(422);
  });

  it('aan Sam gekoppeld, dan registreren als melding: de meldingsdatum en het ontvangsttijdstip van het contactmoment', async () => {
    const vastgelegd = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: BSN_SAM }));
    expect(vastgelegd.status).toBe(201);
    const k = (await vastgelegd.json()) as { id: string; tijdstip: string; aanPersoon: boolean };
    expect(k.aanPersoon).toBe(true);
    expect(JSON.stringify(k)).not.toContain(BSN_SAM);

    expect((await vraag('POST', `/contactmomenten/${k.id}/melding`, 'iris')).status).toBe(404);
    const antwoord = await vraag('POST', `/contactmomenten/${k.id}/melding`, 'daan');
    expect(antwoord.status).toBe(201);
    const geregistreerd = (await antwoord.json()) as { melding: string; meldingsdatum: string };
    expect((await vraag('POST', `/contactmomenten/${k.id}/melding`, 'daan')).status).toBe(409);

    const melding = await databases
      .voor(vlietdorp)
      .selectFrom('melding')
      .select(['ontvangen_op', 'meldingsdatum', 'hulpvraag'])
      .where('id', '=', geregistreerd.melding)
      .executeTakeFirstOrThrow();
    expect(new Date(melding.ontvangen_op ?? 0).toISOString()).toBe(k.tijdstip);
    expect(melding.meldingsdatum).toBe(geregistreerd.meldingsdatum);
    expect(melding.hulpvraag).toBeNull();
    const audit = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'doel'])
      .where('object_id', 'in', [k.id, geregistreerd.melding])
      .where('actortype', '=', 'medewerker')
      .orderBy('id')
      .execute();
    expect(audit).toEqual([
      { handeling: 'contactmoment vastleggen', objecttype: 'contactmoment', doel: 'contact vastleggen' },
      { handeling: 'registreren als melding', objecttype: 'melding', doel: 'melding ontvangen' },
      { handeling: 'registreren als melding geweigerd', objecttype: 'contactmoment', doel: 'melding ontvangen' },
    ]);
  });

  it('andere gemeente: iris legt een contactmoment vast met het BSN van Sam; Heuvelstad kent Sam niet: 422, niets in Vlietdorp', async () => {
    const iris = sub('iris');
    const vanIris = async (gemeente: GemeenteId) => ({
      contactmomenten: await databases
        .voor(gemeente)
        .selectFrom('contactmoment')
        .select('id')
        .where('vastgelegd_door', '=', iris)
        .orderBy('id')
        .execute(),
      audit: await databases
        .voor(gemeente)
        .selectFrom('audit')
        .select(['id', 'handeling', 'objecttype', 'object_id', 'gemeente'])
        .where('actor', '=', iris)
        .orderBy('id')
        .execute(),
    });
    const vlietdorpVoor = await vanIris(vlietdorp);
    const heuvelstadVoor = await vanIris(heuvelstad);

    const antwoord = await vraag('POST', '/contactmomenten', 'iris', contact({ bsn: BSN_SAM }));

    expect(antwoord.status).toBe(422);
    const tekst = await antwoord.text();
    expect(tekst).toContain('de gemeente kent deze persoon niet');
    expect(tekst).not.toContain(BSN_SAM);
    const heuvelstadNa = await vanIris(heuvelstad);
    expect(heuvelstadNa.contactmomenten).toEqual(heuvelstadVoor.contactmomenten);
    const nieuw = heuvelstadNa.audit.filter((r) => !heuvelstadVoor.audit.some((v) => v.id === r.id));
    expect(nieuw.map((r) => [r.handeling, r.objecttype, r.gemeente])).toEqual([
      ['contactmoment vastleggen geweigerd', 'contactmoment', 'heuvelstad'],
    ]);
    expect(await vanIris(vlietdorp)).toEqual(vlietdorpVoor);
  });
});
