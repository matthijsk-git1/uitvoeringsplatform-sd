import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { pasInstellingenToe } from '../app-instellingen.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { meldAan, type TestGebruiker } from '../testhulp/keycloak.testhulp.js';
import { MijnTeamsOpslag } from './adapters/database/team-opslag.js';
import { MIJN_TEAMS_VELDEN, MijnTeamsBekijken } from './application/mijn-teams-bekijken.js';

// GET /mijn-teams tegen de echte database en Keycloak (job omgeving; ADR-0034). Teams, lidmaatschappen en namen
// zet de beheerrol klaar: de app-rol mag ze alleen lezen (ADR-0020, migratie 0020). De testgebruikers zijn gedeeld
// (LES-0011): tara en hanna kunnen ook teamleider zijn van teams uit andere runs of de demo. De controles kijken
// daarom alleen naar de teams van deze run (achtervoegsel), en rekenen nooit op "de enige" of "nog niets".
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

/** Past de payload aan zonder opnieuw te ondertekenen. */
function vervals(token: string, aanpassen: (payload: Record<string, unknown>) => void): string {
  const [kop, inhoud, handtekening] = token.split('.');
  const payload = JSON.parse(Buffer.from(inhoud ?? '', 'base64url').toString('utf8')) as Record<string, unknown>;
  aanpassen(payload);
  return [kop, Buffer.from(JSON.stringify(payload)).toString('base64url'), handtekening].join('.');
}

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

/** Zet de naam van een medewerker, of laat hem staan als hij er al is met deze naam (zoals in scripts/lokaal.sh). */
const zetNaam = (db: Kysely<Schema>, medewerker: string, weergavenaam: string) =>
  db
    .insertInto('medewerker')
    .values({ id: medewerker, weergavenaam })
    .onConflict((oc) => oc.column('id').doUpdateSet({ weergavenaam }))
    .execute();

let databases: GemeenteDatabases;
let gebruikers: Record<string, TestGebruiker>;
let app: INestApplication;
let basis: string;

const sub = (gebruiker: string) => gebruikers[gebruiker]?.id ?? '';
const token = (gebruiker: string) => gebruikers[gebruiker]?.token ?? '';

beforeAll(async () => {
  gebruikers = await meldAan([
    ['vlietdorp', 'tara'],
    ['vlietdorp', 'fatima'],
    ['vlietdorp', 'daan'],
    ['vlietdorp', 'kees'],
    ['heuvelstad', 'hanna'],
    ['heuvelstad', 'iris'],
  ]);
  databases = new GemeenteDatabases(configuratie);

  const vd = alsBeheerder(vlietdorp);
  const hs = alsBeheerder(heuvelstad);
  try {
    await vd
      .insertInto('team')
      .values([
        { id: id('noord'), naam: 'Team Noord' },
        { id: id('zuid'), naam: 'Team Zuid' },
        { id: id('anker'), naam: 'Team Anker' },
        { id: id('vd-hanna'), naam: 'Team van Hanna in Vlietdorp' },
      ])
      .execute();
    await vd
      .insertInto('teamlid')
      .values([
        { team: id('noord'), medewerker: sub('tara'), rol: 'teamleider' },
        { team: id('noord'), medewerker: sub('fatima'), rol: 'consulent' },
        { team: id('noord'), medewerker: sub('daan'), rol: 'consulent' },
        // Een consulent zonder naam in `medewerker`: naam null.
        { team: id('noord'), medewerker: id('u-zonder-naam'), rol: 'consulent' },
        // Alleen teamleider van Noord: staat niet bij de consulenten.
        { team: id('noord'), medewerker: id('u-alleen-leider'), rol: 'teamleider' },
        // Tara is in Zuid alleen consulent: dat maakt haar geen teamleider van Zuid (T5).
        { team: id('zuid'), medewerker: sub('tara'), rol: 'consulent' },
        { team: id('zuid'), medewerker: sub('fatima'), rol: 'consulent' },
        { team: id('anker'), medewerker: sub('tara'), rol: 'teamleider' },
        // Hanna's interne ID als teamleider in Vlietdorp: zij komt alleen in de database van Heuvelstad.
        { team: id('vd-hanna'), medewerker: sub('hanna'), rol: 'teamleider' },
        { team: id('vd-hanna'), medewerker: sub('fatima'), rol: 'consulent' },
      ])
      .execute();
    await zetNaam(vd, sub('fatima'), 'Fatima Synthetisch');
    await zetNaam(vd, sub('daan'), 'Daan Synthetisch');
    await zetNaam(vd, id('u-alleen-leider'), 'Alleen Synthetisch');

    // Heuvelstad: een team met hetzelfde ID als Noord, met tara's interne ID als teamleider. Tara mag het nooit
    // zien: er is geen pad van haar token naar de database van Heuvelstad.
    await hs
      .insertInto('team')
      .values({ id: id('noord'), naam: 'Team Noord (Heuvelstad)' })
      .execute();
    await hs
      .insertInto('teamlid')
      .values([
        { team: id('noord'), medewerker: sub('hanna'), rol: 'teamleider' },
        { team: id('noord'), medewerker: sub('tara'), rol: 'teamleider' },
        { team: id('noord'), medewerker: sub('iris'), rol: 'consulent' },
      ])
      .execute();
    await zetNaam(hs, sub('iris'), 'Iris Synthetisch');
  } finally {
    await vd.destroy();
    await hs.destroy();
  }

  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication({ logger: false });
  pasInstellingenToe(app);
  await app.listen(0, '127.0.0.1');
  basis = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
  await databases?.onModuleDestroy();
});

const vraag = async (tokenOfNiets?: string) =>
  fetch(`${basis}/mijn-teams`, tokenOfNiets ? { headers: { authorization: `Bearer ${tokenOfNiets}` } } : undefined);

interface Team {
  id: string;
  naam: string;
  consulenten: { id: string; naam: string | null }[];
  andereTeams: { id: string; naam: string }[];
}

async function mijnTeamsVan(gebruiker: string): Promise<{ teams: Team[] }> {
  const antwoord = await vraag(token(gebruiker));
  expect(antwoord.status).toBe(200);
  return (await antwoord.json()) as { teams: Team[] };
}
const vanDezeRun = (teams: Team[]) => teams.filter((t) => t.id.endsWith(`-${run}`));

/** Auditregels van een actor over de teams van deze run. */
const auditVan = (gemeente: GemeenteId, actor: string) =>
  databases
    .voor(gemeente)
    .selectFrom('audit')
    .selectAll()
    .where('actor', '=', actor)
    .where('object_id', 'like', `%-${run}`)
    .execute();

describe('GET /mijn-teams (ADR-0034)', () => {
  it('tara: Anker en Noord, op naam; in Noord de consulenten op naam, zonder naam achteraan; en de andere teams met een teamleider', async () => {
    const teams = vanDezeRun((await mijnTeamsVan('tara')).teams);
    const andereTeams = expect.arrayContaining([
      { id: id('vd-hanna'), naam: 'Team van Hanna in Vlietdorp' },
    ]) as unknown;
    // Zuid heeft geen teamleider: daar kan geen melding heen (R-010, AUD-017).
    expect(teams.flatMap((t) => t.andereTeams.map((ander) => ander.id))).not.toContain(id('zuid'));

    expect(teams).toEqual([
      { id: id('anker'), naam: 'Team Anker', verdeling: 'geen', consulenten: [], andereTeams },
      {
        id: id('noord'),
        naam: 'Team Noord',
        verdeling: 'geen',
        consulenten: [
          { id: sub('daan'), naam: 'Daan Synthetisch' },
          { id: sub('fatima'), naam: 'Fatima Synthetisch' },
          { id: id('u-zonder-naam'), naam: null },
        ],
        andereTeams,
      },
    ]);
  });

  it('Zuid niet: daar is tara alleen consulent (R-022, T5)', async () => {
    expect(vanDezeRun((await mijnTeamsVan('tara')).teams).map((t) => t.id)).not.toContain(id('zuid'));
  });

  it('wie alleen teamleider is, staat niet bij de consulenten; tara zelf ook niet', async () => {
    const noord = (await mijnTeamsVan('tara')).teams.find((t) => t.id === id('noord'));
    const ids = noord?.consulenten.map((c) => c.id) ?? [];

    expect(ids).not.toContain(id('u-alleen-leider'));
    expect(ids).not.toContain(sub('tara'));
  });

  it('het antwoord en elk team en elke consulent hebben precies de vaste velden', async () => {
    const antwoord = await mijnTeamsVan('tara');

    expect(Object.keys(antwoord).sort()).toEqual([...MIJN_TEAMS_VELDEN.antwoord].sort());
    for (const team of antwoord.teams) {
      expect(Object.keys(team).sort()).toEqual([...MIJN_TEAMS_VELDEN.team].sort());
      for (const consulent of team.consulenten) {
        expect(Object.keys(consulent).sort()).toEqual([...MIJN_TEAMS_VELDEN.consulent].sort());
      }
    }
  });

  it('elke aanroep: precies één auditregel raadplegen per team in het antwoord, objecttype team, doel werk verdelen, met tijdstip', async () => {
    const hoogsteVoor = BigInt(
      (
        await databases
          .voor(vlietdorp)
          .selectFrom('audit')
          .select((eb) => eb.fn.max('id').as('hoogste'))
          .where('actor', '=', sub('tara'))
          .executeTakeFirst()
      )?.hoogste ?? '0',
    );

    const teams = vanDezeRun((await mijnTeamsVan('tara')).teams).map((t) => t.id);

    const nieuw = (await auditVan(vlietdorp, sub('tara'))).filter((r) => BigInt(r.id) > hoogsteVoor);
    expect(nieuw.map((r) => r.object_id).sort()).toEqual([id('anker'), id('noord')].sort());
    expect(teams.sort()).toEqual([id('anker'), id('noord')].sort());
    for (const r of nieuw) {
      expect(r).toMatchObject({
        gemeente: 'vlietdorp',
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'team',
        doel: 'werk verdelen',
      });
      expect(r.tijdstip).toBeInstanceOf(Date);
      expect(Math.abs(r.tijdstip.getTime() - Date.now())).toBeLessThan(10 * 60_000);
    }
    expect(nieuw.map((r) => r.object_id)).not.toContain(id('zuid'));
    expect(await auditVan(heuvelstad, sub('tara'))).toEqual([]);
  });

  it('niets uit Heuvelstad voor tara, ook niet bij een team met hetzelfde ID en tara als teamleider daar', async () => {
    const teams = (await mijnTeamsVan('tara')).teams;

    expect(teams.map((t) => t.naam)).not.toContain('Team Noord (Heuvelstad)');
    expect(teams.flatMap((t) => t.consulenten.map((c) => c.id))).not.toContain(sub('iris'));
  });

  it('hanna in Heuvelstad krijgt niets van Vlietdorp, ook niet waar haar interne ID daar teamleider is', async () => {
    const teams = vanDezeRun((await mijnTeamsVan('hanna')).teams);

    expect(teams).toMatchObject([
      {
        id: id('noord'),
        naam: 'Team Noord (Heuvelstad)',
        consulenten: [{ id: sub('iris'), naam: 'Iris Synthetisch' }],
      },
    ]);
    expect(teams.flatMap((t) => t.andereTeams.map((ander) => ander.id))).not.toContain(id('zuid'));
    expect(await auditVan(vlietdorp, sub('hanna'))).toEqual([]);
  });

  it('een teamleider zonder team (de use case met de echte database): leeg, geen auditregel', async () => {
    const nieuw = id('u-zonder-team');
    const mijnTeams = new MijnTeamsBekijken(new MijnTeamsOpslag(databases), () => new Date().toISOString());

    expect(await mijnTeams.voor({ id: nieuw, gemeente: vlietdorp, rollen: ['teamleider'] })).toEqual({ teams: [] });
    const regels = await databases.voor(vlietdorp).selectFrom('audit').selectAll().where('actor', '=', nieuw).execute();
    expect(regels).toEqual([]);
  });

  it('zonder token: 401', async () => {
    expect((await vraag()).status).toBe(401);
  });

  it('een gemanipuleerd token (andere gemeente in de issuer): 401', async () => {
    const vervalst = vervals(token('tara'), (payload) => {
      payload['iss'] = String(payload['iss']).replace('/realms/vlietdorp', '/realms/heuvelstad');
    });

    expect((await vraag(vervalst)).status).toBe(401);
  });

  it('een verlopen token (exp in het verleden, niet opnieuw ondertekend): 401', async () => {
    // Een echt verlopen token vraagt wachten op Keycloak; de tokencontrole weigert dat, voor elke route, in
    // token-controle.test.ts en mijn-teams.controller.test.ts.
    const verlopen = vervals(token('tara'), (payload) => {
      payload['exp'] = Math.floor(Date.now() / 1000) - 60;
    });

    expect((await vraag(verlopen)).status).toBe(401);
  });

  it('een consulent (fatima, lid van Noord en Zuid): 403, geen auditregel', async () => {
    expect((await vraag(token('fatima'))).status).toBe(403);

    const regels = await auditVan(vlietdorp, sub('fatima'));
    expect(regels.filter((r) => r.objecttype === 'team')).toEqual([]);
  });

  it('een inwoner (kees): 403, geen auditregel', async () => {
    expect((await vraag(token('kees'))).status).toBe(403);

    const regels = await auditVan(vlietdorp, sub('kees'));
    expect(regels.filter((r) => r.objecttype === 'team')).toEqual([]);
  });
});
