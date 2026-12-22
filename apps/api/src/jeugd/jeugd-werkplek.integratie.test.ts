import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication, LoggerService } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import type { Schema } from '../database/schema.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';

// De werkplek van Jeugd tegen de echte Keycloak en database (job omgeving; R-041 van jeugd, ADR-0042): Joost wijst toe,
// Jasmijn pakt op, en Fatima (Wmo), Tara (teamleider van de Wmo) en Jorien (Jeugd in een andere gemeente) komen er niet bij.
// Een eigen team en een eigen aanvraag per run; de lidmaatschappen gaan er na afloop af (LES-0011).
const log: string[] = [];
const vang = (...delen: unknown[]) => void log.push(delen.map(String).join(' '));
const vanger: LoggerService = { log: vang, error: vang, warn: vang, debug: vang, verbose: vang };

const RUN = randomUUID().slice(0, 8);
const TEAM = `jeugd-${RUN}`;
const AANVRAAG = `JA-${RUN}`;

let beheer: Kysely<Schema>;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

const idVan = (naam: string): string => gebruikers[naam]?.id ?? '';

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  gebruikers = await meldAan([
    ['vlietdorp', 'joost'],
    ['vlietdorp', 'jasmijn'],
    ['vlietdorp', 'jelle'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'tara'],
    ['vlietdorp', 'karolien'],
    ['heuvelstad', 'jorien'],
  ]);
  await beheer.transaction().execute(async (trx) => {
    await trx.insertInto('team').values({ id: TEAM, naam: 'Proef Jeugd', domein: 'jeugd' }).execute();
    await trx
      .insertInto('teamlid')
      .values([
        { team: TEAM, medewerker: idVan('joost'), rol: 'jeugdteamleider' },
        { team: TEAM, medewerker: idVan('jasmijn'), rol: 'jeugdconsulent' },
        { team: TEAM, medewerker: idVan('jelle'), rol: 'jeugdconsulent' },
      ])
      .execute();
    await sql`insert into herkomst (id, soort) values (${`h-${RUN}`}, 'brp')`.execute(trx);
    await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst) values
      (${`kind-${RUN}`}, 'Kai', 'Synthetisch', '2019-05-01', ${`h-${RUN}`}),
      (${`ouder-${RUN}`}, 'Olga', 'Synthetisch', '1990-01-01', ${`h-${RUN}`})`.execute(trx);
    await trx
      .insertInto('jeugdaanvraag')
      .values({
        id: AANVRAAG,
        team: TEAM,
        weg: 'portaal',
        ontvangen_op: '2027-02-08T09:15:00Z',
        datum_van_ontvangst: '2027-02-08',
        voorziening: 'jeugdhulp-ambulant',
        hulpvraag: 'Synthetische hulpvraag MERKWOORD',
        instemming_portaal_op: null,
      })
      .execute();
    for (const [rol, persoon] of [
      ['jeugdige', `kind-${RUN}`],
      ['aanvrager', `ouder-${RUN}`],
    ] as const) {
      await trx
        .insertInto('jeugdbetrokkenheid')
        .values({ aanvraag: AANVRAAG, rol, persoon, koppelgrond: 'bsn', koppelherkomst: `h-${RUN}` })
        .execute();
    }
  });
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: vanger });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await beheer?.deleteFrom('teamlid').where('team', '=', TEAM).execute();
  await beheer?.destroy();
});

async function vraag(pad: string, gebruiker: string, body?: unknown): Promise<{ status: number; body: unknown }> {
  const antwoord = await fetch(`${basis}/jeugd${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: antwoord.status, body: await antwoord.json() };
}

const alleenDeze = (lijst: unknown) => (lijst as { id: string }[]).filter((a) => a.id === AANVRAAG);

describe('de werkplek van Jeugd', () => {
  it('Joost wijst toe zonder de inhoud te zien, Jasmijn ziet haar daarna en pakt op', async () => {
    const teams = await vraag('/teams', 'joost');
    expect(teams.status).toBe(200);
    expect(JSON.stringify(teams.body)).not.toMatch(/MERKWOORD|Kai|Olga|jeugdhulp-ambulant/);
    const team = (teams.body as { id: string; aanvragen: unknown[] }[]).find((t) => t.id === TEAM);
    expect(alleenDeze(team?.aanvragen)).toMatchObject([{ stand: 'nog niet toegewezen', consulent: null }]);
    expect(alleenDeze((await vraag('/werkvoorraad', 'jasmijn')).body)).toEqual([]);

    const toegewezen = await vraag(`/aanvragen/${AANVRAAG}/toewijzen`, 'joost', {
      van: null,
      naar: idVan('jasmijn'),
    });
    expect(toegewezen.body).toEqual({ id: AANVRAAG, consulent: idVan('jasmijn') });

    expect(alleenDeze((await vraag('/werkvoorraad', 'jasmijn')).body)).toMatchObject([{ stand: 'toegewezen' }]);
    expect(await vraag(`/aanvragen/${AANVRAAG}/oppakken`, 'jasmijn', {})).toMatchObject({
      body: { id: AANVRAAG, stand: 'in behandeling' },
    });
    expect(await vraag(`/aanvragen/${AANVRAAG}`, 'jasmijn')).toMatchObject({
      status: 200,
      body: { kind: { naam: 'Kai Synthetisch' }, stand: 'in behandeling' },
    });
  });

  it('wie haar niet behandelt, krijgt hetzelfde als bij een nummer dat niet bestaat', async () => {
    const bestaatNiet = await vraag('/aanvragen/JA-bestaat-niet', 'jasmijn');
    expect(bestaatNiet.status).toBe(404);
    for (const wie of ['jelle', 'joost', 'fatima', 'tara', 'jorien']) {
      expect(await vraag(`/aanvragen/${AANVRAAG}`, wie), wie).toEqual(bestaatNiet);
      expect(await vraag(`/aanvragen/${AANVRAAG}/oppakken`, wie, {}), wie).toEqual(bestaatNiet);
    }
    const poging = { van: idVan('jasmijn'), naar: idVan('jelle'), reden: 'afwezig' };
    for (const wie of ['jasmijn', 'fatima', 'tara', 'jorien']) {
      expect(await vraag(`/aanvragen/${AANVRAAG}/toewijzen`, wie, poging), wie).toEqual(bestaatNiet);
    }
  });

  it('een lijst van het andere domein is 403, ook voor een inwoner', async () => {
    for (const wie of ['fatima', 'tara', 'karolien']) {
      expect((await vraag('/werkvoorraad', wie)).status, wie).toBe(403);
      expect((await vraag('/teams', wie)).status, wie).toBe(403);
    }
    expect((await vraag(`/aanvragen/${AANVRAAG}`, 'karolien')).status).toBe(403);
    const wmo = await fetch(`${basis}/werkvoorraad`, {
      headers: { authorization: `Bearer ${gebruikers['jasmijn']?.token ?? ''}` },
    });
    expect(wmo.status).toBe(403);
  });

  it('geen hulpvraag en geen naam van het kind in de log (JG-I9)', () => {
    expect(log.join('\n')).not.toMatch(/MERKWOORD|Kai Synthetisch/);
  });
});
