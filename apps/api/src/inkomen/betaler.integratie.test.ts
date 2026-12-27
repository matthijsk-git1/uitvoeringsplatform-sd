import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Kysely } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { Administratie, type AdministratieSchema, ROL } from '../financieel-nagebootst/administratie.js';
import type { Gedrag } from '../financieel-nagebootst/gedrag.js';
import { maakDatabase } from '../financieel-nagebootst/inrichten.js';
import { leesFinancieelInstellingen } from '../financieel-nagebootst/instellingen.js';
import { maakServer } from '../financieel-nagebootst/server.js';
import { verbind } from '../financieel-nagebootst/verbinding.js';
import { leesBeheerConfiguratie, leesBetalerConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import {
  haalBetaalopdrachtWeg,
  zetBetaalopdrachtKlaar,
  zetBijstandsaanvraagKlaar,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { BetalerOpslag } from './adapters/database/betaler-opslag.js';
import { NagebootstFinancieelSysteem } from './adapters/financieel/nagebootst-financieel-systeem.js';
import { Betaler } from './application/betaler.js';

// R-069 Het betaalproces met de eigen databaserol tegen het nagebootste financiële systeem, over HTTP en met zijn eigen database (ADR-0049; V-I9, V-I20). Er
// wordt geteld aan de kant van dat systeem. Een andere test kan ook opdrachten hebben achtergelaten: alles filtert op het eigen kenmerk. Synthetische gegevens.

const configuratie = leesBetalerConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const instellingen = leesFinancieelInstellingen(process.env);
const beheerrol = leesBeheerConfiguratie(process.env);

let databases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let financieel: Kysely<AdministratieSchema>;
let financieelBeheer: Kysely<AdministratieSchema>;
let server: Server;
let systeem: NagebootstFinancieelSysteem;
let kenmerk: string;
let nu: string;

beforeAll(async () => {
  await maakDatabase(instellingen.database, beheerrol);
  await maakDatabase(instellingen.database, beheerrol);
  financieel = verbind(instellingen.database, ROL, instellingen.database.wachtwoord);
  financieelBeheer = verbind(instellingen.database, beheerrol.gebruiker, beheerrol.wachtwoord);
  server = maakServer(new Administratie(financieel, () => nu, 5), (fout) => {
    throw fout;
  });
  await new Promise<void>((klaar) => server.listen(0, '127.0.0.1', klaar));
  systeem = new NagebootstFinancieelSysteem(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  databases = new GemeenteDatabases(configuratie);
  beheer = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  server?.closeAllConnections();
  server?.close();
  await Promise.all([
    databases?.onModuleDestroy(),
    beheer?.destroy(),
    financieel?.destroy(),
    financieelBeheer?.destroy(),
  ]);
});

beforeEach(async () => {
  nu = '2027-03-03T10:00:00.000Z';
  kenmerk = await beheer.transaction().execute(async (trx) => {
    const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
    return zetBetaalopdrachtKlaar(trx, aanvraag);
  });
});
afterEach(() => beheer.transaction().execute((trx) => haalBetaalopdrachtWeg(trx, kenmerk)));

const nieuwProces = () => new Betaler(new BetalerOpslag(databases), systeem, { navraagNaSeconden: 1 });
const ronde = (betaler = nieuwProces()) => betaler.ronde(vlietdorp, () => nu);
const later = (seconden: number) => (nu = new Date(Date.parse(nu) + seconden * 1000).toISOString());
const metGedrag = (gedrag: Gedrag) =>
  financieelBeheer
    .insertInto('aanwijzing')
    .values({ gemeente: 'vlietdorp', kenmerk, gedrag })
    .onConflict((c) => c.columns(['gemeente', 'kenmerk']).doUpdateSet({ gedrag }))
    .execute();
const ontvangen = () =>
  financieelBeheer
    .selectFrom('ontvangst')
    .select(['gemeente', 'rekeningnummer', 'naam', 'bedrag'])
    .where('kenmerk', '=', kenmerk)
    .execute();
const antwoorden = async () =>
  (
    await beheer
      .selectFrom('betaalantwoord')
      .select(['poging', 'soort', 'reden'])
      .where('kenmerk', '=', kenmerk)
      .orderBy('volgnummer')
      .execute()
  ).map((a) => [a.soort, a.poging, a.reden]);
const pogingen = async () =>
  (await beheer.selectFrom('betaalpoging').select('nummer').where('kenmerk', '=', kenmerk).execute()).length;

describe('het betaalproces', () => {
  it('betaalt één keer, ook met vijf processen tegelijk en na vijf rondes, met auditregels van Inkomen', async () => {
    await Promise.all(Array.from({ length: 5 }, () => ronde()));
    const betaler = nieuwProces();
    for (let i = 0; i < 4; i += 1) {
      await ronde(betaler);
      later(5);
    }
    expect(await ontvangen()).toEqual([
      { gemeente: 'vlietdorp', rekeningnummer: 'NL91ABNA0417164300', naam: 'Nora Synthetisch', bedrag: 19_600 },
    ]);
    expect(await antwoorden()).toEqual([
      ['aangenomen', 1, null],
      ['uitgevoerd', null, null],
    ]);
    const audit = await beheer
      .selectFrom('audit')
      .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
      .where('object_id', '=', kenmerk)
      .orderBy('id')
      .execute();
    const regel = { actor: 'betaler', actortype: 'systeem', objecttype: 'inkomensbetaling', doel: 'bijstand betalen' };
    expect(audit).toEqual(
      ['aanbieden aan het financiële systeem', 'stand aangenomen', 'stand uitgevoerd'].map((handeling) => ({
        ...regel,
        handeling,
      })),
    );
  });

  it('V-I9 het antwoord komt niet aan: navragen, en één opdracht geteld', async () => {
    await metGedrag('geen antwoord');
    const eerste = await ronde();
    expect([eerste.onbekend, eerste.geenAntwoord]).toEqual([1, true]);
    expect([await pogingen(), await antwoorden()]).toEqual([1, []]);
    later(10);
    await ronde();
    expect(await antwoorden()).toEqual([
      ['aangenomen', null, null],
      ['uitgevoerd', null, null],
    ]);
    expect([await pogingen(), (await ontvangen()).length]).toEqual([1, 1]);
  });

  it('V-I9 de opdracht kwam niet aan: alleen na een beslissing van een mens gaat ze nog een keer', async () => {
    await metGedrag('niet ontvangen');
    await ronde();
    await metGedrag('uitvoeren');
    for (let i = 0; i < 3; i += 1) {
      later(86_400);
      await ronde();
    }
    expect([await pogingen(), await antwoorden(), await ontvangen()]).toEqual([1, [['niet bekend', 1, null]], []]);
    await beheer
      .insertInto('betaalbeslissing')
      .values({ kenmerk, poging: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: nu })
      .execute();
    await ronde();
    later(10);
    await ronde();
    expect([await pogingen(), (await ontvangen()).length]).toEqual([2, 1]);
    expect((await antwoorden()).map((a) => a[0])).toEqual(['niet bekend', 'aangenomen', 'uitgevoerd']);
  });

  it('V-I20 het proces stopt tussen de aanname en het opslaan: een nieuw proces betaalt niet opnieuw', async () => {
    const biedAan = systeem.biedAan.bind(systeem);
    const gestopt = Object.assign(new NagebootstFinancieelSysteem('http://127.0.0.1:1'), {
      vraagNa: systeem.vraagNa.bind(systeem),
      // De opdracht is aangekomen, en dan is het proces weg.
      biedAan: async (...[gemeente, betaling]: Parameters<typeof biedAan>) => {
        await biedAan(gemeente, betaling);
        throw new Error('het proces stopt');
      },
    });
    const verslag = await new Betaler(new BetalerOpslag(databases), gestopt, { navraagNaSeconden: 1 }).ronde(
      vlietdorp,
      () => nu,
    );
    expect(verslag.onverwacht.map((o) => o.kenmerk)).toContain(kenmerk);
    expect([await pogingen(), await antwoorden()]).toEqual([1, []]);
    later(10);
    await ronde();
    expect([await pogingen(), (await ontvangen()).length]).toEqual([1, 1]);
    expect((await antwoorden()).map((a) => a[0])).toEqual(['aangenomen', 'uitgevoerd']);
  });

  it('bewaart een weigering met de reden', async () => {
    await metGedrag('weigeren om het rekeningnummer');
    await ronde();
    expect(await antwoorden()).toEqual([['geweigerd', 1, 'rekeningnummer']]);
  });

  it('ziet dat een uitgevoerde betaling terugkomt', async () => {
    await metGedrag('terugboeken');
    const betaler = nieuwProces();
    await ronde(betaler);
    later(5);
    await ronde(betaler);
    later(5);
    await ronde(betaler);
    expect((await antwoorden()).map((a) => a[0])).toEqual(['aangenomen', 'uitgevoerd', 'teruggeboekt']);
  });

  it('het nagebootste systeem heeft een eigen database: geen rol van een gemeente komt erin, en andersom', async () => {
    const betaler = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp)!;
    const vreemd = verbind(instellingen.database, betaler.gebruiker, betaler.wachtwoord);
    await expect(vreemd.selectFrom('ontvangst').select('id').execute()).rejects.toMatchObject({ code: '42501' });
    await vreemd.destroy();
    await expect(financieel.deleteFrom('ontvangst').where('kenmerk', '=', kenmerk).execute()).rejects.toMatchObject({
      code: '42501',
    });
  });
});
