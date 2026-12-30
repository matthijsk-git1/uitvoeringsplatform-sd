import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import { STANDAARDTEAM } from '../database/migraties/0004-team.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { vandaagInNederland } from '../klok.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { koppelWijk, zetAdresInWijk } from '../testhulp/wijk.testhulp.js';
import { type GeldendeRegel, geldendeRegel, legRegelVast, zetRegelTerug } from '../testhulp/verdeelregel.testhulp.js';

// De keten melden → verdelen → werkvoorraad, tegen de echte AppModule, Keycloak en database (job omgeving;
// R-009, ADR-0027, audit T-02). De koppeling tussen melden en verdelen wordt niet vervangen: juist die moet
// meedoen. Een portaalmelding komt bij het standaardteam (ADR-0020); dat team krijgt alleen voor de duur van
// deze test een verdeelregel en lidmaatschappen, als beheerrol, en afterAll haalt ze weer weg, ook na een
// fout (LES-0011). De integratiebestanden draaien na elkaar (fileParallelism: false).
// - Heuvelstad verdeelt op caseload (C-R02): de consulent met de minste open meldingen in het team.
// - In Vlietdorp hoort de wijk van Kees bij een ander team (R-082, GC-038): de melding gaat van het standaardteam daarheen.
//   Dat team heeft geen verdeelregel; de teamleider ziet de melding, niet toegewezen, in de teamwerkvoorraad (T4).
// - Zonder verdeelregel gebeurt er niets, ook geen auditregel (ADR-0027).
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

function alsBeheerder(gemeente: GemeenteId): Kysely<Schema> {
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    gemeente,
  );
}

let databases: GemeenteDatabases;
const beheerders = new Map<GemeenteId, Kysely<Schema>>();
function beheerder(gemeente: GemeenteId): Kysely<Schema> {
  const db = beheerders.get(gemeente);
  if (!db) throw new Error(`Geen beheerverbinding voor ${gemeente}`);
  return db;
}
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;
const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';

/** Wat de test tijdelijk toevoegt; afterAll haalt precies dit weer weg. */
const tijdelijk = {
  regels: [] as { gemeente: GemeenteId; was: GeldendeRegel | undefined }[],
  leden: [] as { gemeente: GemeenteId; medewerker: string }[],
  hulpmeldingen: [] as { gemeente: GemeenteId; id: string }[],
  /** Wat verder terug moet, zoals de wijk bij een adres. */
  terug: [] as (() => Promise<unknown>)[],
};

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'kees'],
    ['vlietdorp', 'tara'],
    ['heuvelstad', 'anita'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);
  beheerders.set(vlietdorp, alsBeheerder(vlietdorp)).set(heuvelstad, alsBeheerder(heuvelstad));
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  // Opruimen, ook als een test faalde. Daarna nagaan dat er niets van deze run is achtergebleven dat
  // andere tests kan raken: geen verdeelregel die nog geldt, geen lidmaatschap, geen hulpmelding.
  const resten: string[] = [];
  try {
    for (const zetTerug of tijdelijk.terug) await zetTerug();
    for (const { gemeente, was } of tijdelijk.regels) {
      const db = beheerder(gemeente);
      await zetRegelTerug(db, STANDAARDTEAM, was);
      const nu = await geldendeRegel(db, STANDAARDTEAM);
      if ((nu?.soort ?? 'geen') !== (was?.soort ?? 'geen')) resten.push(`verdeelregel ${nu?.id} in ${gemeente}`);
    }
    for (const { gemeente, medewerker } of tijdelijk.leden) {
      const db = beheerder(gemeente);
      await db.deleteFrom('teamlid').where('team', '=', STANDAARDTEAM).where('medewerker', '=', medewerker).execute();
      const over = await db
        .selectFrom('teamlid')
        .select('medewerker')
        .where('team', '=', STANDAARDTEAM)
        .where('medewerker', '=', medewerker)
        .execute();
      if (over.length > 0) resten.push(`lidmaatschap ${medewerker} in ${gemeente}`);
    }
    for (const { gemeente, id: melding } of tijdelijk.hulpmeldingen) {
      await beheerder(gemeente).deleteFrom('melding').where('id', '=', melding).execute();
    }
  } finally {
    await app?.close();
    await databases?.onModuleDestroy();
    for (const db of beheerders.values()) await db.destroy();
  }
  if (resten.length > 0) throw new Error(`Niet opgeruimd: ${resten.join(', ')}`);
});

async function vraag(pad: string, gebruiker: string, body?: unknown): Promise<Response> {
  return fetch(`${basis}${pad}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `Bearer ${gebruikers[gebruiker]?.token ?? ''}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** Een melding via het portaal, zoals een inwoner die doet; geeft het ID. */
async function meld(inwoner: string): Promise<string> {
  const antwoord = await vraag('/portaal/meldingen', inwoner, {
    hulpvraag: 'Synthetische hulpvraag voor de ketentest',
    melding: { voor: 'zichzelf' },
  });
  expect(antwoord.status).toBe(201);
  return ((await antwoord.json()) as { id: string }).id;
}

const meldingIn = (gemeente: GemeenteId, melding: string) =>
  databases
    .voor(gemeente)
    .selectFrom('melding')
    .select(['team', 'toegewezen_aan'])
    .where('id', '=', melding)
    .executeTakeFirstOrThrow();
const toewijzingenVan = (gemeente: GemeenteId, melding: string) =>
  databases
    .voor(gemeente)
    .selectFrom('toewijzing')
    .select(['soort', 'consulent', 'verdeelregel', 'verdeelregel_versie', 'geen_consulent_reden', 'actor'])
    .where('melding', '=', melding)
    .execute();
const verdeelauditVan = (gemeente: GemeenteId, melding: string) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
    .where('object_id', '=', melding)
    .where('actor', '=', 'verdelen')
    .execute();
const signalenVan = (gemeente: GemeenteId, melding: string) =>
  beheerder(gemeente).selectFrom('signaal').select(['team', 'reden']).where('melding', '=', melding).execute();

/**
 * Een verdeelregel op het standaardteam met een versie boven de hoogste die er al is. Die geldt dan (ADR-0027), ook
 * als er al een regel staat, zoals in de demo van pnpm lokaal; na het opruimen geldt die weer, als nieuwe versie.
 */
async function zetRegel(gemeente: GemeenteId, soort: 'caseload'): Promise<{ id: string; versie: number }> {
  const was = await geldendeRegel(beheerder(gemeente), STANDAARDTEAM);
  const regel = { id: id(`VR-${soort}`), soort };
  const versie = await legRegelVast(beheerder(gemeente), STANDAARDTEAM, regel);
  // Alleen wat er vóór de eerste regel van deze test gold, komt terug.
  if (!tijdelijk.regels.some((r) => r.gemeente === gemeente)) tijdelijk.regels.push({ gemeente, was });
  return { id: regel.id, versie };
}

/** Lid van het standaardteam, alleen als dat nog niet zo was; alleen dan ruimt afterAll het op. */
async function maakLid(gemeente: GemeenteId, medewerker: string, rol: 'consulent' | 'teamleider'): Promise<void> {
  const bestaand = await beheerder(gemeente)
    .selectFrom('teamlid')
    .select('rol')
    .where('team', '=', STANDAARDTEAM)
    .where('medewerker', '=', medewerker)
    .executeTakeFirst();
  if (bestaand) {
    if (bestaand.rol !== rol)
      throw new Error(`${medewerker} is al ${bestaand.rol} van het standaardteam in ${gemeente}`);
    return;
  }
  await beheerder(gemeente).insertInto('teamlid').values({ team: STANDAARDTEAM, medewerker, rol }).execute();
  // Alleen wie ooit inlogde, krijgt een melding (AUD-018). De rij blijft staan, zoals na een echte inlog.
  await beheerder(gemeente)
    .insertInto('ooit_ingelogd')
    .values({ medewerker })
    .onConflict((oc) => oc.doNothing())
    .execute();
  tijdelijk.leden.push({ gemeente, medewerker });
}

/** Open meldingen in het standaardteam die aan deze consulent zijn toegewezen (de telling van C-R02). */
const openMeldingenVan = async (gemeente: GemeenteId, consulent: string) =>
  (
    await beheerder(gemeente)
      .selectFrom('melding')
      .select('id')
      .where('team', '=', STANDAARDTEAM)
      .where('toegewezen_aan', '=', consulent)
      .where('status', '<>', 'afgerond')
      .execute()
  ).length;

describe('zonder verdeelregel (ADR-0027)', () => {
  it('Anita meldt bij een team zonder regel: geen toewijzing, geen geschiedenis, geen auditregel van verdelen', async () => {
    // Voorwaarde voor deze test, geen aanname: voor het standaardteam geldt geen regel. De demo van pnpm lokaal zet er wel
    // een (besluiten-briefing-c.md, punt 14); deze ene test vraagt een omgeving zonder demogegevens.
    expect(
      (await geldendeRegel(beheerder(heuvelstad), STANDAARDTEAM))?.soort ?? 'geen',
      'het standaardteam heeft al een verdeelregel (de demo van pnpm lokaal?); draai deze test met pnpm controle:omgeving',
    ).toBe('geen');

    const melding = await meld('anita');

    expect(await meldingIn(heuvelstad, melding)).toEqual({ team: STANDAARDTEAM, toegewezen_aan: null });
    expect(await toewijzingenVan(heuvelstad, melding)).toEqual([]);
    expect(await verdeelauditVan(heuvelstad, melding)).toEqual([]);
    expect(await signalenVan(heuvelstad, melding)).toEqual([]);
  });
});

describe('Heuvelstad verdeelt een portaalmelding op caseload (C-R02)', () => {
  const ander = id('C-ANDER');
  let regel: { id: string; versie: number };

  beforeAll(async () => {
    // Alleen deze twee consulenten in het team; een ander lid zou de uitkomst onbepaald maken.
    const andereLeden = await beheerder(heuvelstad)
      .selectFrom('teamlid')
      .select('medewerker')
      .where('team', '=', STANDAARDTEAM)
      .where('rol', '=', 'consulent')
      .where('medewerker', 'not in', [sub('iris'), ander])
      .execute();
    expect(andereLeden).toEqual([]);
    const afwezig = await beheerder(heuvelstad)
      .selectFrom('afwezigheid')
      .select('id')
      .where('medewerker', '=', sub('iris'))
      .where('van', '<=', vandaagInNederland())
      .where('tot_en_met', '>=', vandaagInNederland())
      .execute();
    expect(afwezig).toEqual([]);

    regel = await zetRegel(heuvelstad, 'caseload');
    await maakLid(heuvelstad, sub('iris'), 'consulent');
    await maakLid(heuvelstad, ander, 'consulent');
    // Iris moet de minste open meldingen hebben, wat eerdere runs ook achterlieten: de andere consulent
    // krijgt er één meer dan Iris nu heeft. Zo hangt de uitkomst niet af van wat er al in de database stond.
    const vanIris = await openMeldingenVan(heuvelstad, sub('iris'));
    const hulp = Array.from({ length: vanIris + 1 }, (_, i) => id(`HULP-${i}`));
    await beheerder(heuvelstad)
      .insertInto('melding')
      .values(hulp.map((m) => ({ id: m, meldingsdatum: '2026-11-02', team: STANDAARDTEAM, toegewezen_aan: ander })))
      .execute();
    tijdelijk.hulpmeldingen.push(...hulp.map((m) => ({ gemeente: heuvelstad, id: m })));
    expect(await openMeldingenVan(heuvelstad, ander)).toBeGreaterThan(await openMeldingenVan(heuvelstad, sub('iris')));
  });

  it('Anita meldt: toegewezen aan Iris, met geschiedenis, een auditregel van de systeemactor en in de werkvoorraad van Iris', async () => {
    const melding = await meld('anita');

    expect(await meldingIn(heuvelstad, melding)).toEqual({ team: STANDAARDTEAM, toegewezen_aan: sub('iris') });
    expect(await toewijzingenVan(heuvelstad, melding)).toEqual([
      {
        soort: 'verdeelregel',
        consulent: sub('iris'),
        verdeelregel: regel.id,
        verdeelregel_versie: regel.versie,
        geen_consulent_reden: null,
        actor: 'verdelen',
      },
    ]);
    expect(await verdeelauditVan(heuvelstad, melding)).toEqual([
      { actor: 'verdelen', actortype: 'systeem', handeling: 'toewijzen', objecttype: 'melding', doel: 'werk verdelen' },
    ]);
    expect(await signalenVan(heuvelstad, melding)).toEqual([]);

    const werkvoorraad = await vraag('/werkvoorraad', 'iris');
    expect(werkvoorraad.status).toBe(200);
    const { meldingen } = (await werkvoorraad.json()) as { meldingen: { id: string }[] };
    expect(meldingen.map((m) => m.id)).toContain(melding);
  });
});

describe('in Vlietdorp hoort de wijk van Kees bij een ander team (R-082, GC-038)', () => {
  const team = id('wijkteam');
  // Het adres van Kees in de testomgeving van de BRP; de wijk is verzonnen.
  const adres = { postcode: '2515LR', huisnummer: 135, wijkcode: '0518Z1' };

  beforeAll(async () => {
    const db = beheerder(vlietdorp);
    await db.insertInto('team').values({ id: team, naam: 'Proefteam wijk' }).execute();
    await db
      .insertInto('teamlid')
      .values({ team, medewerker: sub('tara'), rol: 'teamleider' })
      .execute();
    tijdelijk.terug.push(
      () => koppelWijk(db, adres.wijkcode, null),
      () => db.deleteFrom('teamlid').where('team', '=', team).execute(),
      await zetAdresInWijk(db, adres),
    );
  });

  it('Kees meldt: de melding gaat naar het team van zijn wijk, met welke vastlegging dat koos, en Tara ziet haar daar', async () => {
    const wijkteam = await koppelWijk(beheerder(vlietdorp), adres.wijkcode, team);
    const melding = await meld('kees');

    expect(await meldingIn(vlietdorp, melding)).toEqual({ team, toegewezen_aan: null });
    expect(
      await databases
        .voor(vlietdorp)
        .selectFrom('melding')
        .select(['wijkcode', 'wijkuitkomst', 'wijkteam'])
        .where('id', '=', melding)
        .executeTakeFirst(),
    ).toEqual({ wijkcode: adres.wijkcode, wijkuitkomst: 'gevonden', wijkteam: String(wijkteam) });
    expect(await toewijzingenVan(vlietdorp, melding)).toEqual([]);
    expect(await verdeelauditVan(vlietdorp, melding)).toEqual(
      ['wijk opzoeken', 'team van de wijk'].map((handeling) => ({
        actor: 'verdelen',
        actortype: 'systeem',
        handeling,
        objecttype: 'melding',
        doel: 'werk verdelen',
      })),
    );

    const voorraad = await vraag('/teamwerkvoorraad', 'tara');
    expect(voorraad.status).toBe(200);
    const { meldingen } = (await voorraad.json()) as {
      meldingen: { id: string; team: string; toegewezenAan: string | null }[];
    };
    expect(meldingen.find((m) => m.id === melding)).toMatchObject({ team, toegewezenAan: null, waaromBijTeam: 'wijk' });
  });
});
