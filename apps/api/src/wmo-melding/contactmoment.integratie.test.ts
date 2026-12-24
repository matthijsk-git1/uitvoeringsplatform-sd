import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { STANDAARDTEAM } from '../database/migraties/0004-team.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { TESTBSN_ONBEKEND, TESTNUMMER_ZONDER_ELFPROEF } from '../testhulp/bsn.testhulp.js';

// Contactmomenten tegen de echte Keycloak en database (job omgeving; R-019, R-VB2). Anoniem en aan Kees
// gekoppeld vastleggen, registreren als melding met de meldingsdatum van het contactmoment, en de negatieve
// tests uit security.md. Kees bestaat als persoon zodra hij één keer in het portaal meldde.

const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const BSN_KEES: string = TESTINWONERS.kees.bsn;
// Een BSN dat geen gemeente kan kennen (`personen/adapters/testinwoners.ts`); hetzelfde nummer als in de drivers van
// de specificaties en in de toegankelijkheidscheck. De specificatie zelf noemt geen nummer.
const BSN_ONBEKEND = TESTBSN_ONBEKEND;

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
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['vlietdorp', 'tara'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
  // Kees wordt een bekende persoon van Vlietdorp.
  const gemeld = await vraag('POST', '/portaal/meldingen', 'kees', {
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
    expect((await vraag('POST', '/contactmomenten', 'kees', contact())).status).toBe(403);
    expect((await vraag('POST', '/contactmomenten', 'fatima', contact({ kanaal: 'brief' }))).status).toBe(422);
    expect((await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: BSN_ONBEKEND }))).status).toBe(422);
  });

  it('registreren als melding zonder token 401, als inwoner of teamleider 403: niets geregistreerd, geen auditregel (#302)', async () => {
    const vastgelegd = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: BSN_KEES }));
    expect(vastgelegd.status).toBe(201);
    const { id: k } = (await vastgelegd.json()) as { id: string };
    const auditOp = () =>
      databases.voor(vlietdorp).selectFrom('audit').select(['actor', 'handeling']).where('object_id', '=', k).execute();
    const voor = await auditOp();

    expect((await vraag('POST', `/contactmomenten/${k}/melding`)).status).toBe(401);
    expect((await vraag('POST', `/contactmomenten/${k}/melding`, 'kees')).status).toBe(403);
    expect((await vraag('POST', `/contactmomenten/${k}/melding`, 'tara')).status).toBe(403);

    const geregistreerd = await databases
      .voor(vlietdorp)
      .selectFrom('contactmomentmelding')
      .select('melding')
      .where('contactmoment', '=', k)
      .execute();
    expect(geregistreerd).toEqual([]);
    expect(await auditOp()).toEqual(voor);
    // De weigeringen lieten niets achter: een consulent kan het contactmoment daarna nog registreren.
    expect((await vraag('POST', `/contactmomenten/${k}/melding`, 'daan')).status).toBe(201);
  });

  it('negen cijfers die de elfproef niet halen: 400, niets vastgelegd en het nummer niet in het antwoord', async () => {
    // Negen cijfers zonder elfproef zijn geen BSN (R-006): geen auditregel van een weigering (besluit van Matthijs,
    // 2026-12-03, bij #261).
    const fatima = sub('fatima');
    const telling = async () => ({
      contactmomenten: (
        await databases
          .voor(vlietdorp)
          .selectFrom('contactmoment')
          .select('id')
          .where('vastgelegd_door', '=', fatima)
          .execute()
      ).length,
      audit: (await databases.voor(vlietdorp).selectFrom('audit').select('id').where('actor', '=', fatima).execute())
        .length,
    });
    const voor = await telling();

    const antwoord = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: TESTNUMMER_ZONDER_ELFPROEF }));

    expect(antwoord.status).toBe(400);
    expect(await antwoord.text()).not.toContain(TESTNUMMER_ZONDER_ELFPROEF);
    expect(await telling()).toEqual(voor);
  });

  it('een vormfout met een geldig BSN: 400, één auditregel van de weigering zonder het BSN, niets vastgelegd (#261)', async () => {
    // ADR-0032: elke weigering met een BSN schrijft een auditregel, ook als de vorm van de rest niet klopt. Zonder
    // BSN schrijft een vormfout geen regel. De test kijkt alleen naar wat deze run toevoegt (LES-0011).
    const fatima = sub('fatima');
    const vanFatima = async () => ({
      contactmomenten: (
        await databases
          .voor(vlietdorp)
          .selectFrom('contactmoment')
          .select('id')
          .where('vastgelegd_door', '=', fatima)
          .execute()
      ).map((k) => k.id),
      audit: await databases
        .voor(vlietdorp)
        .selectFrom('audit')
        .select(['id', 'actortype', 'handeling', 'objecttype', 'object_id', 'doel'])
        .where('actor', '=', fatima)
        .orderBy('id')
        .execute(),
    });
    const nieuweRegels = (voor: Awaited<ReturnType<typeof vanFatima>>, na: Awaited<ReturnType<typeof vanFatima>>) =>
      na.audit.filter((r) => !voor.audit.some((v) => v.id === r.id));

    for (const body of [
      contact({ bsn: BSN_KEES, kanaal: 'x'.repeat(41) }),
      contact({ bsn: BSN_KEES, toelichting: 'een veld dat niet bestaat' }),
    ]) {
      const voor = await vanFatima();

      const antwoord = await vraag('POST', '/contactmomenten', 'fatima', body);

      expect(antwoord.status).toBe(400);
      expect(await antwoord.text()).not.toContain(BSN_KEES);
      const na = await vanFatima();
      expect(na.contactmomenten).toEqual(voor.contactmomenten);
      const nieuw = nieuweRegels(voor, na);
      expect(
        nieuw.map(({ actortype, handeling, objecttype, doel }) => ({ actortype, handeling, objecttype, doel })),
      ).toEqual([
        {
          actortype: 'medewerker',
          handeling: 'contactmoment vastleggen geweigerd',
          objecttype: 'contactmoment',
          doel: 'contact vastleggen',
        },
      ]);
      expect(nieuw.map((r) => r.object_id)).not.toContain(BSN_KEES);
      expect(na.contactmomenten).not.toContain(nieuw[0]?.object_id);
    }

    const voor = await vanFatima();
    expect((await vraag('POST', '/contactmomenten', 'fatima', contact({ kanaal: 'x'.repeat(41) }))).status).toBe(400);
    expect(nieuweRegels(voor, await vanFatima())).toEqual([]);
  });

  it('eigen gemeente: fatima legt vast met een BSN dat Vlietdorp niet kent: 422 en één auditregel in Vlietdorp, zonder het BSN', async () => {
    // Het bewust geaccepteerde orakel (ADR-0032, dreigingsmodel CM1): de weigering blijft traceerbaar. De
    // test kijkt alleen naar de regels die deze run toevoegt, op hun eigen sleutels (LES-0011).
    const fatima = sub('fatima');
    const ONBEKEND = BSN_ONBEKEND;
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

  it('aan Kees gekoppeld, dan registreren als melding: de meldingsdatum en het ontvangsttijdstip van het contactmoment', async () => {
    const vastgelegd = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: BSN_KEES }));
    expect(vastgelegd.status).toBe(201);
    const k = (await vastgelegd.json()) as { id: string; tijdstip: string; aanPersoon: boolean };
    expect(k.aanPersoon).toBe(true);
    expect(JSON.stringify(k)).not.toContain(BSN_KEES);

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

  it('Kees stemde in met het portaal: na registreren staat de ontvangstbevestiging als bericht klaar (besluit 10, #274)', async () => {
    // Instemming kan niet terug; Kees krijgt haar ook in andere tests (LES-0011). Zo staat ze er zeker.
    const gemeld = await vraag('POST', '/portaal/meldingen', 'kees', {
      hulpvraag: 'Synthetische hulpvraag',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });
    expect(gemeld.status).toBe(201);
    const vastgelegd = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: BSN_KEES }));
    const k = (await vastgelegd.json()) as { id: string };

    const antwoord = await vraag('POST', `/contactmomenten/${k.id}/melding`, 'daan');
    expect(antwoord.status).toBe(201);
    const geregistreerd = (await antwoord.json()) as {
      melding: string;
      bevestiging: { onderzoek: { einddatum: string }; persoonlijkPlan: { totEnMet: string } };
    };

    const lijst = (await (await vraag('GET', '/portaal/berichten', 'kees')).json()) as {
      id: string;
      melding: string | null;
      soort: string;
    }[];
    const berichten = lijst.filter((b) => b.melding === geregistreerd.melding);
    expect(berichten).toEqual([expect.objectContaining({ soort: 'ontvangstbevestiging' })]);
    expect(berichten[0]!.id).not.toContain(geregistreerd.melding);
    const bericht = (await (await vraag('GET', `/portaal/berichten/${berichten[0]!.id}`, 'kees')).json()) as {
      inhoud: unknown;
    };
    expect(bericht.inhoud).toEqual(geregistreerd.bevestiging);
    // De datums voor de kennisgeving staan erbij, uit de momentopname (migratie 0024).
    const rij = await databases
      .voor(vlietdorp)
      .selectFrom('bericht')
      .select(['onderzoek_tot', 'plan_tot'])
      .where('id', '=', berichten[0]!.id)
      .executeTakeFirstOrThrow();
    expect(rij).toEqual({
      onderzoek_tot: geregistreerd.bevestiging.onderzoek.einddatum,
      plan_tot: geregistreerd.bevestiging.persoonlijkPlan.totEnMet,
    });
  });

  it('twee keer tegelijk registreren: de tweede wacht, botst en krijgt 409 met één auditregel; één melding (ADR-0033)', async () => {
    // Echt tegelijk, zonder pg_sleep: transactie A registreert het contactmoment en blijft open. Verzoek B
    // wacht dan op A; dat ziet de test aan pg_blocking_pids. Dan commit A, en B botst op de sleutel.
    const vastgelegd = await vraag('POST', '/contactmomenten', 'fatima', contact({ bsn: BSN_KEES }));
    expect(vastgelegd.status).toBe(201);
    const k = (await vastgelegd.json()) as { id: string; tijdstip: string };
    const db = databases.voor(vlietdorp);
    const meldingVanA = randomUUID();

    const a = await db.startTransaction().execute();
    let b: Promise<Response> | undefined;
    try {
      const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(a);
      const pidVanA = rows[0]?.pid;
      await a
        .insertInto('melding')
        .values({
          id: meldingVanA,
          meldingsdatum: k.tijdstip.slice(0, 10),
          ontvangen_op: k.tijdstip,
          team: STANDAARDTEAM,
          hulpvraag: null,
          toegewezen_aan: null,
        })
        .execute();
      await a
        .insertInto('contactmomentmelding')
        .values({ contactmoment: k.id, melding: meldingVanA, geregistreerd_door: sub('fatima'), tijdstip: k.tijdstip })
        .execute();

      b = vraag('POST', `/contactmomenten/${k.id}/melding`, 'daan');
      const tot = Date.now() + 10_000;
      for (;;) {
        const wachtend = await sql<{ aantal: number }>`
          select count(*)::int as aantal from pg_stat_activity where ${pidVanA} = any(pg_blocking_pids(pid))`.execute(
          db,
        );
        if ((wachtend.rows[0]?.aantal ?? 0) > 0) break;
        if (Date.now() > tot) throw new Error('Verzoek B wacht niet op transactie A');
        await new Promise((klaar) => setTimeout(klaar, 20));
      }
      await a.commit().execute();
    } catch (fout) {
      await a.rollback().execute();
      await b?.catch(() => undefined);
      throw fout;
    }

    const antwoord = await b;
    expect(antwoord.status).toBe(409);

    const registraties = await db
      .selectFrom('contactmomentmelding')
      .select('melding')
      .where('contactmoment', '=', k.id)
      .execute();
    expect(registraties).toEqual([{ melding: meldingVanA }]);
    // De eerste poging van B rolde terug: alleen de melding van A heeft het tijdstip van dit contactmoment.
    const meldingen = await db
      .selectFrom('melding')
      .select('id')
      .where('ontvangen_op', '=', new Date(k.tijdstip))
      .execute();
    expect(meldingen).toEqual([{ id: meldingVanA }]);
    const audit = await db
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', k.id)
      .where('handeling', '=', 'registreren als melding geweigerd')
      .execute();
    expect(audit).toEqual([
      {
        actor: sub('daan'),
        handeling: 'registreren als melding geweigerd',
        objecttype: 'contactmoment',
        doel: 'melding ontvangen',
      },
    ]);
  });

  it('andere gemeente: iris legt een contactmoment vast met het BSN van Kees; Heuvelstad kent Kees niet: 422, niets in Vlietdorp', async () => {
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

    const antwoord = await vraag('POST', '/contactmomenten', 'iris', contact({ bsn: BSN_KEES }));

    expect(antwoord.status).toBe(422);
    const tekst = await antwoord.text();
    expect(tekst).toContain('de gemeente kent deze persoon niet');
    expect(tekst).not.toContain(BSN_KEES);
    const heuvelstadNa = await vanIris(heuvelstad);
    expect(heuvelstadNa.contactmomenten).toEqual(heuvelstadVoor.contactmomenten);
    const nieuw = heuvelstadNa.audit.filter((r) => !heuvelstadVoor.audit.some((v) => v.id === r.id));
    expect(nieuw.map((r) => [r.handeling, r.objecttype, r.gemeente])).toEqual([
      ['contactmoment vastleggen geweigerd', 'contactmoment', 'heuvelstad'],
    ]);
    expect(await vanIris(vlietdorp)).toEqual(vlietdorpVoor);
  });
});
