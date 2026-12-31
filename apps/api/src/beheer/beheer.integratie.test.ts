import { randomInt, randomUUID } from 'node:crypto';
import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie, leesTeambeheerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPool, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { log } from '../log/log.js';
import { MeldingBezet } from '../bezet/melding-bezet.js';
import { dagInNederland } from '../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { leesOndertekening } from '../ondertekening/adapters/database/ondertekening-lezen.js';
import { BeheerOpslag } from './adapters/database/beheer-opslag.js';
import type { Productvan } from './domain/aanbod-wijzigen.js';
import { AanbodBeheren } from './application/aanbod-beheren.js';
import { GebruikOpslag } from '../gebruik/adapters/database/gebruik-opslag.js';
import { GebruikBeheren } from './application/gebruik-beheren.js';
import { InrichtingBekijken } from './application/inrichting-bekijken.js';
import type { Beheerder } from './application/poorten.js';
import { WijkenBeheren } from './application/wijken-beheren.js';
import { zetAdresInWijk } from '../testhulp/wijk.testhulp.js';
import { BeheerGeweigerd, NietGevonden } from './application/beheerhandeling.js';
import { OndertekeningBeheren } from './application/ondertekening-beheren.js';
import { TeamsBeheren } from './application/teams-beheren.js';
import type { Beleidswens } from '../inkomen/domain/beleid.js';
import { BeleidBeheren } from './application/beleid-beheren.js';
import { ControlesBeheren } from './application/controles-beheren.js';
import { VoorstellenGoedkeuren } from './application/voorstellen-goedkeuren.js';
import { SignaalgrenzenBeheren } from './application/signaalgrenzen-beheren.js';
import { VerdeelregelBeheren } from './application/verdeelregel-beheren.js';

// Het beheer tegen de echte database (R-023, ADR-0035), als teambeheer_<gemeente> (migratie 0027): elke wijziging laat
// via de trigger (migratie 0026) een rij in de geschiedenis en een auditregel na met de beheerder als actor; de
// weigeringen en het raadplegen schrijft de use case. Twee transacties tegelijk met pg_blocking_pids, niet met
// pg_sleep (LES-0015). Eigen teams en medewerkers per run (LES-0011); synthetische ID's en namen. De gemeente komt
// uit de beheerder; Heuvelstad ziet niets van Vlietdorp (BE-S2).
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;
const uuid = () => randomUUID();

const configuratie = leesConfiguratie(process.env);
const teambeheer = leesTeambeheerConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const namen = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', namen);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: id('u-bram'), gemeente: vlietdorp, rollen: ['beheerder'] };
const LOTTE: Beheerder = { id: id('u-lotte'), gemeente: heuvelstad, rollen: ['beheerder'] };

function alsBeheerrol(gemeente: GemeenteId): Kysely<Schema> {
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
let kort: GemeenteDatabases;
let vd: Kysely<Schema>;
let hs: Kysely<Schema>;
let teller = 0;
const teams: string[] = [];

beforeAll(() => {
  databases = new GemeenteDatabases(teambeheer);
  // Een lock_timeout van 300 ms, voor "bezet" (ADR-0033).
  kort = new GemeenteDatabases(
    teambeheer,
    (v, g) => new Kysely<Schema>({ dialect: new PostgresDialect({ pool: maakPool(v, g, log, 300) }) }),
  );
  vd = alsBeheerrol(vlietdorp);
  hs = alsBeheerrol(heuvelstad);
});

afterAll(async () => {
  // Alleen de lidmaatschappen van deze run weg; de teams blijven (de geschiedenis groeit alleen).
  if (teams.length > 0) await vd?.deleteFrom('teamlid').where('team', 'in', teams).execute();
  await vd?.destroy();
  await hs?.destroy();
  await databases?.onModuleDestroy();
  await kort?.onModuleDestroy();
});

const beheren = (d: GemeenteDatabases = databases) => new TeamsBeheren(new BeheerOpslag(d), () => id(`T-${++teller}`));

async function nieuwTeam(naam = 'Team Proef', domein?: 'jeugd'): Promise<string> {
  const team = await beheren().maakTeam(BRAM, { naam, ...(domein && { domein }) });
  teams.push(team.id);
  return team.id;
}

async function nieuweMedewerker(naam = 'Proef Synthetisch'): Promise<string> {
  const m = uuid();
  await beheren().voegMedewerkerToe(BRAM, { id: m, naam });
  return m;
}

const auditOver = (db: Kysely<Schema>, objectId: string) =>
  db
    .selectFrom('audit')
    .select(['actor', 'actortype', 'handeling', 'objecttype', 'doel'])
    .where('object_id', '=', objectId)
    .orderBy('id')
    .execute();

describe('wijzigingen als teambeheer_<gemeente>, met de beheerder als actor', () => {
  it('een team aanmaken en hernoemen: geschiedenis en audit met de beheerder, doel toegang inrichten', async () => {
    const team = await nieuwTeam('Team Oost');
    await beheren().hernoemTeam(BRAM, team, { naam: 'Team Oost-West' });

    expect(await vd.selectFrom('team').selectAll().where('id', '=', team).execute()).toEqual([
      { id: team, naam: 'Team Oost-West', domein: 'wmo' },
    ]);
    expect(
      await vd
        .selectFrom('team_geschiedenis')
        .select(['soort', 'naam', 'actor', 'actortype'])
        .where('team', '=', team)
        .orderBy('id')
        .execute(),
    ).toEqual([
      { soort: 'toevoegen', naam: 'Team Oost', actor: BRAM.id, actortype: 'medewerker' },
      { soort: 'wijzigen', naam: 'Team Oost-West', actor: BRAM.id, actortype: 'medewerker' },
    ]);
    const metBram = { actor: BRAM.id, actortype: 'medewerker', objecttype: 'team', doel: 'toegang inrichten' };
    expect(await auditOver(vd, team)).toEqual([
      { ...metBram, handeling: 'toevoegen' },
      { ...metBram, handeling: 'wijzigen' },
    ]);
  });

  it('een medewerker toevoegen, lid maken en het lidmaatschap beëindigen', async () => {
    const team = await nieuwTeam();
    const m = await nieuweMedewerker('Mila Synthetisch');
    await beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'teamleider' });
    await beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'consulent' });
    const na = await beheren().beeindigLid(BRAM, team, { medewerker: m, rol: 'consulent' });

    expect(na.leden).toEqual([{ medewerker: m, naam: 'Mila Synthetisch', rol: 'teamleider', ingelogd: false }]);
    expect(
      await vd
        .selectFrom('teamlid_geschiedenis')
        .select(['soort', 'rol', 'actor'])
        .where('team', '=', team)
        .orderBy('id')
        .execute(),
    ).toEqual([
      { soort: 'toevoegen', rol: 'teamleider', actor: BRAM.id },
      { soort: 'toevoegen', rol: 'consulent', actor: BRAM.id },
      { soort: 'verwijderen', rol: 'consulent', actor: BRAM.id },
    ]);
    // De naam alleen in de geschiedenis, niet in de audit (BE-I2).
    expect(await auditOver(vd, m)).toEqual([
      {
        actor: BRAM.id,
        actortype: 'medewerker',
        handeling: 'toevoegen',
        objecttype: 'medewerker',
        doel: 'toegang inrichten',
      },
    ]);
  });

  it('één team met de laatste wijzigingen: wie, wanneer en wat, ook van de beheerrol; en welk team nieuwe zaken krijgt (AUD-075)', async () => {
    const team = await nieuwTeam('Team Oost');
    const m = await nieuweMedewerker('Mila Synthetisch');
    await beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'teamleider' });
    await beheren().hernoemTeam(BRAM, team, { naam: 'Team Oost-West' });
    // Buiten de werkplek om, zoals scripts/lokaal.sh: de trigger legt de beheerrol vast.
    await vd.insertInto('teamlid').values({ team, medewerker: m, rol: 'consulent' }).execute();

    const { team: nu, wijzigingen, meer } = await beheren().team(BRAM, team);
    expect([nu.naam, nu.leden.length, meer]).toEqual(['Team Oost-West', 2, false]);
    const mila = { id: m, naam: 'Mila Synthetisch' };
    expect(
      wijzigingen.map(({ soort, door, naam, naamOud, lid, rol }) => [soort, door, naamOud, naam, lid, rol]),
    ).toEqual([
      ['lid toegevoegd', null, null, null, mila, 'consulent'],
      ['naam gewijzigd', { id: BRAM.id, naam: null }, 'Team Oost', 'Team Oost-West', null, null],
      ['lid toegevoegd', { id: BRAM.id, naam: null }, null, null, mila, 'teamleider'],
      ['team aangemaakt', { id: BRAM.id, naam: null }, null, 'Team Oost', null, null],
    ]);
    expect(wijzigingen.every((w) => w.tijdstip instanceof Date)).toBe(true);
    expect((await auditOver(vd, team)).slice(-2).map((a) => a.handeling)).toEqual([
      'raadplegen',
      'geschiedenis raadplegen',
    ]);
  });

  it('de naam uit de inlog staat bij de wijziging, en de beheerder komt niet bij de medewerkers (migratie 0127)', async () => {
    const sanne: Beheerder = { ...BRAM, id: id('u-sanne'), naam: 'Sanne Synthetisch' };
    const team = await beheren().maakTeam(sanne, { naam: 'Team Naam' });
    teams.push(team.id);
    // Vijf keer tegelijk met een nieuwe naam: geen fout, en overal de naam van nu.
    const anders = { ...sanne, naam: 'Sanne Voorbeeld' };
    await Promise.all(
      ['A', 'B', 'C', 'D', 'E'].map((l) => beheren().hernoemTeam(anders, team.id, { naam: `Team ${l}` })),
    );

    const { wijzigingen } = await beheren().team(sanne, team.id);
    expect(wijzigingen.map((w) => w.door)).toEqual(Array(6).fill({ id: sanne.id, naam: 'Sanne Voorbeeld' }));
    expect((await beheren().medewerkers(BRAM)).medewerkers.map((m) => m.id)).not.toContain(sanne.id);
    expect(await hs.selectFrom('beheerdernaam').selectAll().where('id', '=', sanne.id).execute()).toEqual([]);
    expect((await auditOver(vd, sanne.id))[0]).toEqual({
      actor: sanne.id,
      actortype: 'medewerker',
      handeling: 'naam uit de inlog vastleggen',
      objecttype: 'beheerdernaam',
      doel: 'toegang inrichten',
    });
  });

  it('zonder naam uit de inlog telt de naam die een beheerder bij de medewerkers invulde', async () => {
    const noor: Beheerder = { ...BRAM, id: id('u-noor') };
    const team = await beheren().maakTeam(noor, { naam: 'Team Naam' });
    teams.push(team.id);
    const naam = async () => (await beheren().team(BRAM, team.id)).wijzigingen[0]?.door?.naam;
    expect(await naam()).toBeNull();
    await beheren().voegMedewerkerToe(BRAM, { id: noor.id, naam: 'Noor Synthetisch' });
    expect(await naam()).toBe('Noor Synthetisch');
  });

  // Het tijdstip is dat van de transactie, dus alles wat de beheerrol in één keer wijzigt heeft hetzelfde.
  it('wijzigingen uit één transactie staan op volgorde: eerst het team, dan de leden op nummer (AUD-075)', async () => {
    const team = id('T-tegelijk');
    // Een nummer van acht en een van negen cijfers: als tekst staat 9… na 1…, als getal ervoor.
    const [eerder, later] = [randomInt(90_000_000, 100_000_000), randomInt(100_000_000, 200_000_000)];
    await vd.transaction().execute(async (trx) => {
      await trx.insertInto('team').values({ id: team, naam: 'Team Tegelijk' }).execute();
      await sql`insert into teamlid_geschiedenis (id, tijdstip, soort, actor, actortype, team, medewerker, rol)
        values
        (${eerder}, now(), 'toevoegen', current_user, 'beheer', ${team}, 'u-eerder', 'consulent'),
        (${later}, now(), 'toevoegen', current_user, 'beheer', ${team}, 'u-later', 'consulent')`.execute(trx);
    });

    const { wijzigingen } = await beheren().team(BRAM, team);

    expect(new Set(wijzigingen.map((w) => w.tijdstip.getTime())).size).toBe(1);
    expect(wijzigingen.map(({ soort, lid }) => [soort, lid?.id ?? null])).toEqual([
      ['lid toegevoegd', 'u-later'],
      ['lid toegevoegd', 'u-eerder'],
      ['team aangemaakt', null],
    ]);
  });

  it('lezen: een auditregel raadplegen per team en per medewerker in het antwoord', async () => {
    const team = await nieuwTeam('Team Lezen');
    const m = await nieuweMedewerker('Lena Synthetisch');

    const { teams: gezien } = await beheren().teams(BRAM);
    const { medewerkers } = await beheren().medewerkers(BRAM);

    expect(gezien.map((t) => t.id)).toContain(team);
    expect(medewerkers).toContainEqual({ id: m, naam: 'Lena Synthetisch', ingelogd: false });
    expect((await auditOver(vd, team)).filter((r) => r.handeling === 'raadplegen')).toEqual([
      {
        actor: BRAM.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'team',
        doel: 'toegang inrichten',
      },
    ]);
    expect((await auditOver(vd, m)).filter((r) => r.handeling === 'raadplegen')).toHaveLength(1);
    // Na de eerste inlog (AUD-018) ziet de beheerder dat, bij de medewerker en in het team.
    await vd.insertInto('ooit_ingelogd').values({ medewerker: m }).execute();
    expect((await beheren().medewerkers(BRAM)).medewerkers).toContainEqual({
      id: m,
      naam: 'Lena Synthetisch',
      ingelogd: true,
    });
  });
});

describe('weigeringen, met een auditregel (BE-R2, BH8)', () => {
  it('een consulent met een open melding in het team: 422 nog werk in dit team; het lid blijft', async () => {
    const team = await nieuwTeam();
    const m = await nieuweMedewerker();
    await beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'consulent' });
    await vd
      .insertInto('melding')
      .values({ id: id(`M-${++teller}`), meldingsdatum: '2026-12-01', toegewezen_aan: m, team, status: 'nieuw' })
      .execute();

    await expect(beheren().beeindigLid(BRAM, team, { medewerker: m, rol: 'consulent' })).rejects.toEqual(
      new BeheerGeweigerd('nog werk in dit team'),
    );
    expect(await vd.selectFrom('teamlid').select('rol').where('team', '=', team).execute()).toEqual([
      { rol: 'consulent' },
    ]);
    expect((await auditOver(vd, team)).at(-1)).toEqual({
      actor: BRAM.id,
      actortype: 'medewerker',
      handeling: 'lidmaatschap beeindigen geweigerd',
      objecttype: 'team',
      doel: 'toegang inrichten',
    });
  });

  it('een consulent met een afgeronde melding met een open taak: 422 nog werk in dit team; na het afhandelen van de taak eindigt het lidmaatschap (ADR-0038, optie 6A)', async () => {
    const team = await nieuwTeam();
    const m = await nieuweMedewerker();
    await beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'consulent' });
    const melding = id(`M-${++teller}`);
    await vd
      .insertInto('melding')
      .values({ id: melding, meldingsdatum: '2026-12-01', toegewezen_aan: m, team, status: 'afgerond' })
      .execute();
    const taak = (
      await vd.insertInto('taak').values({ soort: 'overdracht', melding }).returning('id').executeTakeFirstOrThrow()
    ).id;

    await expect(beheren().beeindigLid(BRAM, team, { medewerker: m, rol: 'consulent' })).rejects.toEqual(
      new BeheerGeweigerd('nog werk in dit team'),
    );
    expect(await vd.selectFrom('teamlid').select('rol').where('team', '=', team).execute()).toEqual([
      { rol: 'consulent' },
    ]);

    // De taak is afgehandeld: de afgeronde melding is geen werk meer.
    await vd
      .insertInto('taakafhandeling')
      .values({ taak, afgehandeld_door: m, tijdstip: '2026-12-02T09:00:00.000Z' })
      .execute();
    await beheren().beeindigLid(BRAM, team, { medewerker: m, rol: 'consulent' });
    expect(await vd.selectFrom('teamlid').select('rol').where('team', '=', team).execute()).toEqual([]);
  });

  it('een consulent met alleen een afgeronde melding zonder taak: het lidmaatschap eindigt', async () => {
    const team = await nieuwTeam();
    const m = await nieuweMedewerker();
    await beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'consulent' });
    await vd
      .insertInto('melding')
      .values({ id: id(`M-${++teller}`), meldingsdatum: '2026-12-01', toegewezen_aan: m, team, status: 'afgerond' })
      .execute();

    await beheren().beeindigLid(BRAM, team, { medewerker: m, rol: 'consulent' });

    expect(await vd.selectFrom('teamlid').select('rol').where('team', '=', team).execute()).toEqual([]);
  });

  it('een team van Vlietdorp bestaat niet voor de beheerder van Heuvelstad: 404, de auditregel in Heuvelstad', async () => {
    const team = await nieuwTeam('Team Alleen Vlietdorp');

    await expect(beheren().hernoemTeam(LOTTE, team, { naam: 'Overgenomen' })).rejects.toBeInstanceOf(NietGevonden);

    expect(await vd.selectFrom('team').select('naam').where('id', '=', team).execute()).toEqual([
      { naam: 'Team Alleen Vlietdorp' },
    ]);
    expect((await auditOver(hs, team)).map((r) => [r.actor, r.handeling])).toEqual([
      [LOTTE.id, 'team hernoemen geweigerd'],
    ]);
  });
});

/** Wacht tot een andere backend op `pid` wacht. Na vijf seconden: de tweede wacht niet, dus geen lock. */
async function wachtTotGeblokkeerd(pid: number): Promise<void> {
  const tot = Date.now() + 5_000;
  while (Date.now() < tot) {
    const { rows } = await sql<{ aantal: number }>`
      select count(*)::int as aantal from pg_stat_activity where ${pid} = any(pg_blocking_pids(pid))
    `.execute(vd);
    if ((rows[0]?.aantal ?? 0) > 0) return;
    await new Promise((klaar) => setTimeout(klaar, 20));
  }
  throw new Error('De tweede transactie wacht niet op de eerste');
}

/** De beheerrol doet `eerst` in een open transactie; pas als `tweede` daarop wacht, commit de eerste. */
async function terwijlDeEersteVasthoudt<T>(
  eerst: (trx: Transaction<Schema>) => Promise<void>,
  tweede: () => Promise<T>,
): Promise<PromiseSettledResult<T>> {
  let uitkomst: Promise<PromiseSettledResult<T>> | undefined;
  await vd.transaction().execute(async (trx) => {
    await eerst(trx);
    const { rows } = await sql<{ pid: number }>`select pg_backend_pid() as pid`.execute(trx);
    const pid = rows[0]?.pid;
    if (pid === undefined) throw new Error('Geen pid');
    uitkomst = tweede().then(
      (value): PromiseSettledResult<T> => ({ status: 'fulfilled', value }),
      (reason: unknown): PromiseSettledResult<T> => ({ status: 'rejected', reason }),
    );
    await wachtTotGeblokkeerd(pid);
  });
  if (uitkomst === undefined) throw new Error('De tweede is niet gestart');
  return uitkomst;
}

const lockOpTeam = (trx: Transaction<Schema>, team: string) =>
  sql`select pg_advisory_xact_lock(hashtextextended(${`verdelen:${team}`}, 0))`.execute(trx);

describe('tegelijk (ADR-0033, BE-T3, LES-0015)', () => {
  it('twee keer hetzelfde lidmaatschap tegelijk: de tweede wacht op de lock en krijgt 422 al lid, geen 500', async () => {
    const team = await nieuwTeam();
    const m = await nieuweMedewerker();

    const uitkomst = await terwijlDeEersteVasthoudt(
      async (trx) => {
        await lockOpTeam(trx, team);
        await trx.insertInto('teamlid').values({ team, medewerker: m, rol: 'consulent' }).execute();
      },
      () => beheren().voegLidToe(BRAM, team, { medewerker: m, rol: 'consulent' }),
    );

    expect(uitkomst.status === 'rejected' ? uitkomst.reason : undefined).toEqual(new BeheerGeweigerd('al lid'));
    expect((await auditOver(vd, team)).at(-1)?.handeling).toBe('lid toevoegen geweigerd');
  });

  it('verdelen houdt het team vast: het beheer wacht, en gaat daarna door', async () => {
    const team = await nieuwTeam('Team Wacht');

    const uitkomst = await terwijlDeEersteVasthoudt(
      (trx) => lockOpTeam(trx, team).then(() => undefined),
      () => beheren().hernoemTeam(BRAM, team, { naam: 'Team Gewacht' }),
    );

    expect(uitkomst.status).toBe('fulfilled');
    expect(await vd.selectFrom('team').select('naam').where('id', '=', team).execute()).toEqual([
      { naam: 'Team Gewacht' },
    ]);
  });

  it('wacht de lock te lang: bezet, een auditregel bezet, niets veranderd', async () => {
    const team = await nieuwTeam('Team Bezet');
    let fout: unknown;
    await vd.transaction().execute(async (trx) => {
      await lockOpTeam(trx, team);
      fout = await beheren(kort)
        .hernoemTeam(BRAM, team, { naam: 'Te laat' })
        .then(
          () => undefined,
          (f: unknown) => f,
        );
    });

    expect(fout).toBeInstanceOf(MeldingBezet);
    expect(await vd.selectFrom('team').select('naam').where('id', '=', team).execute()).toEqual([
      { naam: 'Team Bezet' },
    ]);
    expect((await auditOver(vd, team)).at(-1)?.handeling).toBe('team hernoemen bezet');
  });
});

describe('de inrichting bekijken als teambeheer_<gemeente> (R-050, AUD-014)', () => {
  const bekijken = () => new InrichtingBekijken(new BeheerOpslag(databases), () => '2027-02-15T10:00:00.000Z');

  it('de instelling, de producten met hun aanbieder, de bewaartermijnen en de verdeelregel die nu geldt', async () => {
    const team = await nieuwTeam('Team Verdeling');
    const regel = id('VR');
    await vd
      .insertInto('verdeelregel')
      .values(['geen', 'caseload'].map((soort, i) => ({ id: regel, versie: i + 1, team, soort })))
      .execute();
    const inrichting = await bekijken().inrichting(BRAM);
    expect(inrichting.instelling).toMatchObject({
      toets: 'altijd',
      ondertekening: [
        { domein: 'wmo', functie: 'teammanager Wmo' },
        { domein: 'jeugd', functie: 'teammanager Jeugd' },
        { domein: 'inkomen' },
      ],
    });
    expect(inrichting.producten).toContainEqual({
      domein: 'jeugd',
      voorziening: 'ambulante jeugdhulp',
      aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
      categorie: '45',
      code: 'VJ45',
      laatsteDag: null,
    });
    expect(inrichting.voorzieningen).toContainEqual({ domein: 'wmo', naam: 'begeleiding' });
    expect(inrichting.bewaartermijnen.map((b) => [b.domein, b.nummer, b.jaren, b.weken])).toEqual([
      ['wmo', '8.1.1', 15, null],
      ['jeugd', '8.1.2', 20, null],
    ]);
    expect(inrichting.verdeelregels.filter((r) => r.team.id === team)).toEqual([
      { team: { id: team, naam: 'Team Verdeling' }, soort: 'caseload', versie: 2 },
    ]);
    // De regel van deze test is van nu.
    expect(inrichting.laatstGewijzigd.verdeelregels?.getTime()).toBeGreaterThan(Date.now() - 60_000);
    const audit = await vd
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id', 'doel'])
      .where('actor', '=', BRAM.id)
      .where('doel', '=', 'inrichting beheren')
      .where('handeling', '=', 'raadplegen')
      .where('object_id', 'in', ['vlietdorp', team])
      .orderBy('id')
      .execute();
    expect(audit).toEqual([
      { handeling: 'raadplegen', objecttype: 'inrichting', object_id: 'vlietdorp', doel: 'inrichting beheren' },
    ]);

    // Stopt het team met de regel, dan verdeelt het niet automatisch (AUD-097); sinds R-076 staat ook dat er.
    await vd.insertInto('verdeelregel').values({ id: regel, versie: 3, team, soort: 'geen' }).execute();
    expect((await bekijken().inrichting(BRAM)).verdeelregels.filter((r) => r.team.id === team)).toEqual([
      { team: { id: team, naam: 'Team Verdeling' }, soort: 'geen', versie: 3 },
    ]);
  });

  it('Heuvelstad ziet de eigen inrichting: geen toets, en niets van Vlietdorp', async () => {
    const inrichting = await bekijken().inrichting(LOTTE);
    expect(inrichting.instelling).toMatchObject({ toets: 'nooit', meldenNamensAnder: false });
    expect(inrichting.aanbieders.map((a) => a.naam).join()).not.toContain('Vlietdorp');
  });
});

describe('de wijken en hun team, als teambeheer_<gemeente> (R-082, ADR-0027)', () => {
  const wijken = () => new WijkenBeheren(new BeheerOpslag(databases), () => new Date().toISOString());
  const WIJK = '0518Z2';
  /** Ver weg, en per run een andere dag: wat deze test vastlegt, gaat nooit in. */
  const straks = dagInNederland(new Date(Date.now() + (3000 + randomInt(100_000)) * 86_400_000).toISOString());

  it('koppelen en intrekken met de beheerder als actor in de geschiedenis en de audit; een team zonder teamleider weigert ook de database', async () => {
    const team = await nieuwTeam('Team Wijk');
    await vd
      .insertInto('teamlid')
      .values({ team, medewerker: id('tl-wijk'), rol: 'teamleider' })
      .execute();
    const zetTerug = await zetAdresInWijk(vd, { postcode: '9998ZW', huisnummer: 7, wijkcode: WIJK });
    try {
      const stand = async () => (await wijken().bekijken(BRAM)).wijken.find((w) => w.wijkcode === WIJK);
      const versie = (await stand())?.versie ?? -1;
      const gekoppeld = await wijken().koppel(BRAM, WIJK, { team, ingangsdag: straks, versie });
      expect(gekoppeld.gepland).toContainEqual({ ingangsdag: straks, team: { id: team, naam: 'Team Wijk' } });
      const ingetrokken = await wijken().trekIn(BRAM, WIJK, { ingangsdag: straks, versie: gekoppeld.versie });
      expect(ingetrokken.gepland.map((g) => g.ingangsdag)).not.toContain(straks);

      const { wijzigingen } = await wijken().bekijken(BRAM);
      expect(wijzigingen.slice(0, 2)).toMatchObject([
        { door: { id: BRAM.id }, soort: 'ingetrokken', wijkcode: WIJK, team: null, ingangsdag: straks },
        { door: { id: BRAM.id }, soort: 'vastgelegd', wijkcode: WIJK, team: { id: team }, ingangsdag: straks },
      ]);
      const audit = await vd
        .selectFrom('audit')
        .select(['actor', 'handeling', 'doel'])
        .where('objecttype', '=', 'wijkteam')
        .where(
          'object_id',
          'in',
          [gekoppeld, ingetrokken].map((w) => `${WIJK}/${String(w.versie)}`),
        )
        .execute();
      expect(audit).toEqual([1, 2].map(() => ({ actor: BRAM.id, handeling: 'toevoegen', doel: 'inrichting beheren' })));

      const leeg = await nieuwTeam('Team Leeg');
      const wens = { team: leeg, ingangsdag: straks, versie: ingetrokken.versie };
      await expect(wijken().koppel(BRAM, WIJK, wens)).rejects.toMatchObject({ reden: 'team zonder teamleider' });
      const rechtstreeks = new BeheerOpslag(databases).binnen(BRAM.gemeente, BRAM.id, (opslag) =>
        opslag.voegWijkteamToe({ wijkcode: WIJK, team: leeg, geldtVan: straks, ingetrokken: false }),
      );
      await expect(rechtstreeks).rejects.toThrow('heeft geen teamleider');
    } finally {
      await zetTerug();
    }
  });

  it('Heuvelstad ziet de wijken van Vlietdorp niet, en kan er niets aan wijzigen', async () => {
    expect((await wijken().bekijken(LOTTE)).wijken.map((w) => w.wijkcode)).not.toContain(WIJK);
    const wens = { team: null, ingangsdag: straks, versie: 0 };
    await expect(wijken().koppel(LOTTE, WIJK, wens)).rejects.toBeInstanceOf(NietGevonden);
  });
});

describe('het gebruik van de schermen, als teambeheer_<gemeente> (R-087, ADR-0054)', () => {
  const gebruik = () => new GebruikBeheren(new BeheerOpslag(databases));

  it('aanzetten, bekijken en uitzetten: met de beheerder in de audit, en na uitzetten zijn de tellers weg; Heuvelstad merkt er niets van', async () => {
    const vooraf = await vd.selectFrom('gemeente_instelling').select('gebruik_tellen').executeTakeFirstOrThrow();
    const tellers = await vd.selectFrom('gebruiksteller').selectAll().execute();
    const elders = await gebruik().bekijken(LOTTE);
    await vd.updateTable('gemeente_instelling').set({ gebruik_tellen: false }).execute();
    await vd.deleteFrom('gebruiksteller').execute();
    const [{ laatste }] = (
      await sql<{ laatste: string }>`select coalesce(max(id), 0) as laatste from audit`.execute(vd)
    ).rows as [{ laatste: string }];
    try {
      expect(await gebruik().zet(BRAM, true)).toMatchObject({ tellen: true, maanden: [] });
      await expect(gebruik().zet(BRAM, true)).rejects.toMatchObject({ reden: 'intussen gewijzigd' });
      const teller = { week: '2026-12-07', soort: 'begonnen', onderwerp: 'besluit', bij: '', aantal: 4 };
      await vd.insertInto('gebruiksteller').values(teller).execute();
      const { maanden } = await gebruik().bekijken(BRAM);
      expect(maanden.map((m) => [m.maand, m.formulieren.find((f) => f.formulier === 'besluit')?.begonnen])).toEqual([
        ['2026-12', 4],
      ]);

      expect(await gebruik().zet(BRAM, false)).toMatchObject({ tellen: false, maanden: [] });
      expect(await vd.selectFrom('gebruiksteller').selectAll().execute()).toEqual([]);
      const audit = await vd
        .selectFrom('audit')
        .select(['handeling', 'objecttype', 'doel'])
        .where('actor', '=', BRAM.id)
        .where('id', '>', laatste)
        .where('objecttype', '!=', 'beheerdernaam')
        .orderBy('id')
        .execute();
      expect(audit.map((r) => `${r.handeling} ${r.objecttype}`)).toEqual([
        'wijzigen gemeente_instelling',
        'gebruik tellen aanzetten geweigerd gebruik',
        'raadplegen gebruik',
        'wijzigen gemeente_instelling',
        'gebruikstellers weggooien gebruik',
      ]);
      expect(new Set(audit.map((r) => r.doel))).toEqual(new Set(['inrichting beheren']));
      expect(await gebruik().bekijken(LOTTE)).toEqual(elders);
    } finally {
      await vd.updateTable('gemeente_instelling').set(vooraf).execute();
      if (tellers.length > 0) await vd.insertInto('gebruiksteller').values(tellers).execute();
    }
  });

  it('een telling die al onderweg is als de beheerder uitzet, laat geen teller achter', async () => {
    const vooraf = await vd.selectFrom('gemeente_instelling').select('gebruik_tellen').executeTakeFirstOrThrow();
    const tellers = await vd.selectFrom('gebruiksteller').selectAll().execute();
    const toepassing = new GemeenteDatabases(configuratie);
    const tel = () =>
      new GebruikOpslag(toepassing).telOp(
        vlietdorp,
        { soort: 'begonnen', onderwerp: 'besluit', bij: '' },
        kalenderdatum('2026-12-07'),
        kalenderdatum('2025-12-01'),
      );
    const inTrx = (trx: Transaction<Schema>) =>
      new GebruikBeheren(
        new BeheerOpslag({
          voor: () => ({ transaction: () => ({ execute: (werk: (t: typeof trx) => unknown) => werk(trx) }) }),
        } as unknown as GemeenteDatabases),
      );
    try {
      await vd.updateTable('gemeente_instelling').set({ gebruik_tellen: true }).execute();
      await vd.deleteFrom('gebruiksteller').execute();
      await tel();
      expect(await vd.selectFrom('gebruiksteller').select('aantal').execute()).toEqual([{ aantal: 1 }]);

      // De werkplek vroeg al of er geteld wordt, en kreeg ja. Het ophogen komt pas na het uitzetten.
      const uitkomst = await terwijlDeEersteVasthoudt(async (trx) => void (await inTrx(trx).zet(BRAM, false)), tel);

      expect(uitkomst.status).toBe('fulfilled');
      expect(await vd.selectFrom('gebruiksteller').selectAll().execute()).toEqual([]);
    } finally {
      await toepassing.onModuleDestroy();
      await vd.updateTable('gemeente_instelling').set(vooraf).execute();
      await vd.deleteFrom('gebruiksteller').execute();
      if (tellers.length > 0) await vd.insertInto('gebruiksteller').values(tellers).execute();
    }
  });
});

describe('wie een besluit ondertekent, als teambeheer_<gemeente> (R-074, ADR-0052)', () => {
  const ondertekening = (d: GemeenteDatabases = databases) =>
    new OndertekeningBeheren(new BeheerOpslag(d), () => new Date().toISOString());
  /** Ver weg, en per run een andere dag: wat deze tests vastleggen, gaat nooit in. */
  const straks = (erbij = 0) =>
    dagInNederland(new Date(Date.now() + (3000 + randomInt(100_000) + erbij) * 86_400_000).toISOString());
  const nieuw = { functie: `proeffunctie ${run}`, mandaatbesluit: 'Mandaatbesluit proef (synthetisch)' };
  const auditVan = (actor: string) =>
    vd
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id', 'doel'])
      .where('actor', '=', actor)
      .orderBy('id')
      .execute();
  const eenBeheerder = (naam: string): Beheerder => ({ ...BRAM, id: id(naam) });

  it('vastleggen en intrekken: de stand van nu blijft, en de geschiedenis en de audit noemen de beheerder', async () => {
    const wie = eenBeheerder('u-ondertekening');
    const dag = straks();
    const nu = await leesOndertekening(vd, 'jeugd');

    const na = await ondertekening().wijzig(wie, 'jeugd', { ...nieuw, ingangsdag: dag });
    expect(na).toMatchObject({ domein: 'jeugd', nu });
    expect(na.gepland).toContainEqual({ ...nieuw, ingangsdag: dag });

    const terug = await ondertekening().trekIn(wie, 'jeugd', dag);
    expect(terug.gepland.map((g) => g.ingangsdag)).not.toContain(dag);

    const { wijzigingen } = await ondertekening().bekijken(wie, 'jeugd');
    expect(wijzigingen.slice(0, 2)).toMatchObject([
      { soort: 'ingetrokken', ingangsdag: dag, functie: null, door: { id: wie.id } },
      { soort: 'vastgelegd', ingangsdag: dag, functie: nieuw.functie, door: { id: wie.id } },
    ]);
    expect(wijzigingen[0]?.tijdstip).toBeInstanceOf(Date);
    const doel = { objecttype: 'ondertekening', doel: 'inrichting beheren' };
    const genummerd = expect.stringMatching(/^jeugd\/\d+$/) as string;
    expect(await auditVan(wie.id)).toEqual([
      { ...doel, handeling: 'toevoegen', object_id: genummerd },
      { ...doel, handeling: 'toevoegen', object_id: genummerd },
      { ...doel, handeling: 'raadplegen', object_id: 'jeugd' },
      { ...doel, handeling: 'geschiedenis raadplegen', object_id: 'jeugd' },
    ]);
  });

  it('een dag in het verleden: geweigerd met een auditregel, en er komt niets bij', async () => {
    const wie = eenBeheerder('u-verleden');
    const gisteren = dagInNederland(new Date(Date.now() - 86_400_000).toISOString());
    await expect(ondertekening().wijzig(wie, 'jeugd', { ...nieuw, ingangsdag: gisteren })).rejects.toEqual(
      new BeheerGeweigerd('dag in het verleden'),
    );
    expect((await auditVan(wie.id)).map((a) => a.handeling)).toEqual(['ondertekening wijzigen geweigerd']);
  });

  it('twee keer hetzelfde tegelijk: één vastlegging, de ander hoort dat er niets verandert (LES-0015)', async () => {
    const wie = eenBeheerder('u-tegelijk');
    const dag = straks();
    const uitkomsten = await Promise.allSettled(
      [1, 2].map(() => ondertekening().wijzig(wie, 'jeugd', { ...nieuw, ingangsdag: dag })),
    );
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('niets veranderd'),
    ]);
    await ondertekening().trekIn(wie, 'jeugd', dag);
  });

  it('Heuvelstad ziet en verandert niets van Vlietdorp (BE-S2)', async () => {
    const dag = straks();
    await ondertekening().wijzig(BRAM, 'jeugd', { ...nieuw, ingangsdag: dag });
    const gezien = await ondertekening().bekijken(LOTTE, 'jeugd');
    expect(JSON.stringify(gezien)).not.toContain(nieuw.functie);
    await expect(ondertekening().trekIn(LOTTE, 'jeugd', dag)).rejects.toEqual(
      new BeheerGeweigerd('geen geplande wijziging'),
    );
    await ondertekening().trekIn(BRAM, 'jeugd', dag);
  });
});

describe('de verdeelregel van een team, als teambeheer_<gemeente> (R-076, ADR-0052)', () => {
  const verdeelregel = (d: GemeenteDatabases = databases) =>
    new VerdeelregelBeheren(new BeheerOpslag(d), () => new Date().toISOString());
  const overDagen = (dagen: number) => dagInNederland(new Date(Date.now() + dagen * 86_400_000).toISOString());
  const eenBeheerder = (naam: string): Beheerder => ({ ...BRAM, id: id(naam) });

  it('van de gevolgen tot intrekken; de geschiedenis en de audit noemen de beheerder', async () => {
    const wie = eenBeheerder('u-verdeelregel');
    const team = await nieuwTeam('Team Verdeelt');
    await beheren().voegLidToe(BRAM, team, { medewerker: await nieuweMedewerker(), rol: 'consulent' });
    await vd
      .insertInto('melding')
      .values({ id: id('M-verdeelregel'), meldingsdatum: overDagen(0), status: 'nieuw', team })
      .execute();
    const dag = overDagen(30);
    const wens = { soort: 'caseload', ingangsdag: dag } as const;

    // Wie nog nooit inlogde, doet niet mee: dan vindt de regel niemand, en blijft de melding liggen.
    expect(await verdeelregel().gevolgen(wie, team, wens)).toEqual({
      consulenten: { doenMee: 0, afwezig: 0, nooitIngelogd: 1 },
      meldingen: { krijgenConsulent: 0, blijvenLiggen: 1 },
    });
    const naam = { id: team, naam: 'Team Verdeelt' };
    expect(await verdeelregel().kies(wie, team, { ...wens, versie: 0 })).toEqual({
      team: naam,
      nu: 'geen',
      gepland: [wens],
      versie: 1,
    });
    const nogEens = verdeelregel().kies(wie, team, { soort: 'geen', ingangsdag: dag, versie: 0 });
    await expect(nogEens).rejects.toEqual(new BeheerGeweigerd('intussen gewijzigd'));
    expect(await verdeelregel().trekIn(wie, team, { ingangsdag: dag, versie: 1 })).toMatchObject({
      nu: 'geen',
      gepland: [],
      versie: 2,
    });
    await verdeelregel().kies(wie, team, { soort: 'caseload', ingangsdag: overDagen(0), versie: 2 });

    const overzicht = await verdeelregel().bekijken(wie, team);
    expect([overzicht.nu, overzicht.versie, overzicht.meer]).toEqual(['caseload', 3, false]);
    expect(overzicht.wijzigingen).toEqual(
      [
        { soort: 'vastgelegd', verdeling: 'caseload', ingangsdag: overDagen(0) },
        { soort: 'ingetrokken', verdeling: 'geen', ingangsdag: dag },
        { soort: 'vastgelegd', verdeling: 'caseload', ingangsdag: dag },
      ].map((w) => ({ ...w, tijdstip: expect.any(Date) as Date, door: { id: wie.id, naam: null } })),
    );
    const audit = await vd
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id', 'doel'])
      .where('actor', '=', wie.id)
      .orderBy('id')
      .execute();
    const regel = { objecttype: 'verdeelregel', object_id: team, doel: 'inrichting beheren' };
    const versie = (nummer: number) => ({
      ...regel,
      handeling: 'toevoegen',
      object_id: `verdeelregel-${team}/${nummer}`,
    });
    expect(audit).toEqual([
      { ...regel, handeling: 'raadplegen' },
      versie(1),
      { ...regel, handeling: 'verdeelregel wijzigen geweigerd' },
      versie(2),
      versie(3),
      { ...regel, handeling: 'raadplegen' },
      { ...regel, handeling: 'geschiedenis raadplegen' },
    ]);
  });

  it('twee beheerders tegelijk: één keuze telt, de ander hoort dat er iets veranderd is (LES-0015)', async () => {
    const team = await nieuwTeam('Team Tegelijk');
    const uitkomsten = await Promise.allSettled(
      ['u-een', 'u-twee'].map((naam) =>
        verdeelregel().kies(eenBeheerder(naam), team, { soort: 'caseload', ingangsdag: overDagen(0), versie: 0 }),
      ),
    );
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('intussen gewijzigd'),
    ]);
  });

  it('een team van Jeugd en een team van een andere gemeente zijn hier onbekend (BE-S2)', async () => {
    const jeugd = await nieuwTeam('Team Jeugd', 'jeugd');
    const team = await nieuwTeam('Team Vlietdorp');
    await expect(verdeelregel().bekijken(BRAM, jeugd)).rejects.toBeInstanceOf(NietGevonden);
    await expect(verdeelregel().bekijken(LOTTE, team)).rejects.toBeInstanceOf(NietGevonden);
    const wens = { soort: 'caseload', ingangsdag: overDagen(0), versie: 0 } as const;
    await expect(verdeelregel().kies(LOTTE, team, wens)).rejects.toBeInstanceOf(NietGevonden);
    expect(await hs.selectFrom('verdeelregel').select('id').where('team', '=', team).execute()).toEqual([]);
  });
});

describe('de signaalgrenzen, als teambeheer_<gemeente> (R-077, ADR-0052)', () => {
  const grenzen = () => new SignaalgrenzenBeheren(new BeheerOpslag(databases), () => new Date().toISOString());
  /** Ver weg, en per run een andere dag: wat deze tests vastleggen, gaat nooit in. */
  const straks = () => dagInNederland(new Date(Date.now() + (3000 + randomInt(100_000)) * 86_400_000).toISOString());
  const eenBeheerder = (naam: string): Beheerder => ({ ...BRAM, id: id(naam) });
  const grens = async (wie: Beheerder) => {
    const van = (await grenzen().bekijken(wie)).signaalgrenzen.find((g) => g.termijn === 'wmo-onderzoek');
    if (van === undefined) throw new Error('Geen signaalgrens voor het onderzoek');
    return van;
  };

  it('van de gevolgen tot intrekken; de geschiedenis en de audit noemen de beheerder', async () => {
    const wie = eenBeheerder('u-signaalgrens');
    const { nu, versie } = await grens(BRAM);
    const wens = { dagen: nu === 28 ? 27 : 28, ingangsdag: straks() };
    const voor = await grenzen().gevolgen(wie, 'wmo-onderzoek', wens);
    const vandaag = dagInNederland(new Date().toISOString());
    await vd
      .insertInto('melding')
      .values({ id: id('M-signaalgrens'), meldingsdatum: vandaag, status: 'nieuw', team: 'standaard' })
      .execute();
    // De melding van vandaag loopt, en heeft nog ruim tijd. Een andere test kan er tegelijk een bij zetten.
    const na = await grenzen().gevolgen(wie, 'wmo-onderzoek', wens);
    expect(na.lopend).toBeGreaterThan(voor.lopend);
    await vd.updateTable('melding').set({ status: 'afgerond' }).where('id', '=', id('M-signaalgrens')).execute();

    const gekozen = await grenzen().kies(wie, 'wmo-onderzoek', { ...wens, versie });
    expect(gekozen).toMatchObject({ termijn: 'wmo-onderzoek', nu });
    expect(gekozen.gepland).toContainEqual(wens);
    await expect(grenzen().kies(wie, 'wmo-onderzoek', { ...wens, dagen: 20, versie })).rejects.toEqual(
      new BeheerGeweigerd('intussen gewijzigd'),
    );
    const terug = await grenzen().trekIn(wie, 'wmo-onderzoek', {
      ingangsdag: wens.ingangsdag,
      versie: gekozen.versie,
    });
    expect([terug.nu, terug.gepland.map((g) => g.ingangsdag)]).toEqual([
      nu,
      expect.not.arrayContaining([wens.ingangsdag]),
    ]);

    expect((await grens(wie)).wijzigingen.slice(0, 2)).toEqual(
      [
        { soort: 'ingetrokken', dagen: null, ingangsdag: wens.ingangsdag },
        { soort: 'vastgelegd', ...wens },
      ].map((w) => ({ ...w, tijdstip: expect.any(Date) as Date, door: { id: wie.id, naam: null } })),
    );
    const audit = await vd
      .selectFrom('audit')
      .select(['handeling', 'object_id', 'doel'])
      .where('actor', '=', wie.id)
      .where('object_id', 'like', 'wmo-onderzoek%')
      .orderBy('id')
      .execute();
    const doel = 'inrichting beheren';
    const kijken = { handeling: 'raadplegen', object_id: 'wmo-onderzoek', doel };
    expect(audit).toEqual([
      kijken,
      kijken,
      { handeling: 'toevoegen', object_id: `wmo-onderzoek/${gekozen.versie}`, doel },
      { ...kijken, handeling: 'signaalgrens wijzigen geweigerd' },
      { handeling: 'toevoegen', object_id: `wmo-onderzoek/${terug.versie}`, doel },
      kijken,
      { ...kijken, handeling: 'geschiedenis raadplegen' },
    ]);
  });

  it('twee beheerders tegelijk: één keuze telt, de ander hoort dat er iets veranderd is (LES-0015)', async () => {
    const { nu, versie } = await grens(BRAM);
    const wens = { dagen: nu === 28 ? 27 : 28, ingangsdag: straks() };
    const uitkomsten = await Promise.allSettled(
      ['u-een', 'u-twee'].map((naam) => grenzen().kies(eenBeheerder(naam), 'wmo-onderzoek', { ...wens, versie })),
    );
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('intussen gewijzigd'),
    ]);
    const stand = await grens(BRAM);
    await grenzen().trekIn(BRAM, 'wmo-onderzoek', { ingangsdag: wens.ingangsdag, versie: stand.versie });
  });

  it('Heuvelstad ziet en verandert niets van Vlietdorp (BE-S2)', async () => {
    const buren = await grens(LOTTE);
    const { nu, versie } = await grens(BRAM);
    const wens = { dagen: nu === 28 ? 27 : 28, ingangsdag: straks() };
    const gekozen = await grenzen().kies(BRAM, 'wmo-onderzoek', { ...wens, versie });
    expect(await grens(LOTTE)).toEqual(buren);
    await grenzen().trekIn(BRAM, 'wmo-onderzoek', { ingangsdag: wens.ingangsdag, versie: gekozen.versie });
  });
});

describe('de controles, als teambeheer_<gemeente> (R-078, ADR-0052)', () => {
  const controles = () => new ControlesBeheren(new BeheerOpslag(databases), () => new Date().toISOString());
  /** Ver weg, en per run een andere dag: wat deze tests vastleggen, gaat nooit in. */
  const straks = () => dagInNederland(new Date(Date.now() + (3000 + randomInt(100_000)) * 86_400_000).toISOString());
  // In Vlietdorp uit: een inwoner mag er ook voor een ander melden.
  const CONTROLE = 'alleen-voor-jezelf';
  const controle = async (wie: Beheerder) => {
    const van = (await controles().bekijken(wie)).controles.find((c) => c.controle === CONTROLE);
    if (van === undefined) throw new Error(`Geen controle ${CONTROLE}`);
    return van;
  };
  /** Een geplande "aan" intrekken vraagt een tweede persoon; de beheerrol kan het zonder. */
  const ruimOp = (ingangsdag: string) =>
    vd.insertInto('controle').values({ controle: CONTROLE, geldt_van: ingangsdag, aan: null }).execute();

  it('van de gevolgen tot aanzetten; de geschiedenis en de audit noemen de beheerder', async () => {
    const wie: Beheerder = { ...BRAM, id: id('u-controle') };
    const { aan, versie } = await controle(BRAM);
    const ingangsdag = straks();
    expect(await controles().gevolgen(wie, CONTROLE, ingangsdag)).toEqual({ vervalt: 0 });
    const gezet = await controles().zetAan(wie, CONTROLE, { ingangsdag, versie });
    try {
      expect([aan, gezet.aan]).toEqual([false, false]);
      expect(gezet.gepland).toContainEqual({ ingangsdag, aan: true, intrekken: 'voorstel' });
      await expect(controles().zetAan(wie, CONTROLE, { ingangsdag, versie })).rejects.toEqual(
        new BeheerGeweigerd('intussen gewijzigd'),
      );
      expect((await controle(wie)).wijzigingen[0]).toEqual({
        soort: 'vastgelegd',
        aan: true,
        ingangsdag,
        tijdstip: expect.any(Date) as Date,
        door: { id: wie.id, naam: null },
        voorstel: null,
      });
    } finally {
      await ruimOp(ingangsdag);
    }
    const audit = await vd
      .selectFrom('audit')
      .select(['handeling', 'object_id', 'doel'])
      .where('actor', '=', wie.id)
      .where('object_id', 'like', `${CONTROLE}%`)
      .orderBy('id')
      .execute();
    const doel = 'inrichting beheren';
    const kijken = { handeling: 'raadplegen', object_id: CONTROLE, doel };
    expect(audit).toEqual([
      kijken,
      { handeling: 'toevoegen', object_id: `${CONTROLE}/${gezet.versie}`, doel },
      { ...kijken, handeling: 'controle aanzetten geweigerd' },
      kijken,
      { ...kijken, handeling: 'geschiedenis raadplegen' },
    ]);
  });

  it('twee beheerders tegelijk: één keuze telt, de ander hoort dat er iets veranderd is (LES-0015)', async () => {
    const { versie } = await controle(BRAM);
    const ingangsdag = straks();
    const uitkomsten = await Promise.allSettled(
      ['u-een', 'u-twee'].map((naam) =>
        controles().zetAan({ ...BRAM, id: id(naam) }, CONTROLE, { ingangsdag, versie }),
      ),
    );
    await ruimOp(ingangsdag);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('intussen gewijzigd'),
    ]);
  });

  it('Heuvelstad ziet en verandert niets van Vlietdorp (BE-S2)', async () => {
    const buren = await controle(LOTTE);
    const { versie } = await controle(BRAM);
    const ingangsdag = straks();
    await controles().zetAan(BRAM, CONTROLE, { ingangsdag, versie });
    await ruimOp(ingangsdag);
    expect(await controle(LOTTE)).toEqual(buren);
  });
});

describe('voorstellen en goedkeuren, als teambeheer_<gemeente> (R-079, ADR-0052)', () => {
  const nu = () => new Date().toISOString();
  const controles = () => new ControlesBeheren(new BeheerOpslag(databases), nu);
  const goedkeuren = () => new VoorstellenGoedkeuren(new BeheerOpslag(databases), nu);
  const straks = () => dagInNederland(new Date(Date.now() + (3000 + randomInt(100_000)) * 86_400_000).toISOString());
  // In Vlietdorp aan, en geen scenario zet haar uit.
  const CONTROLE = 'andere-vaststeller';
  const GIJS: Beheerder = { ...BRAM, id: id('u-gijs'), rollen: ['goedkeurder'] };
  const WAAROM = 'Synthetisch: een proef.';
  const stand = async () => {
    const van = (await controles().bekijken(BRAM)).controles.find((c) => c.controle === CONTROLE);
    if (van === undefined) throw new Error(`Geen controle ${CONTROLE}`);
    return van;
  };
  const stelVoor = async (wie: Beheerder, ingangsdag: Kalenderdatum) => {
    const { versie } = await stand();
    const { voorstel } = await controles().stelVoor(wie, {
      controle: CONTROLE,
      soort: 'uitzetten',
      ingangsdag,
      versie,
      waarom: WAAROM,
    });
    if (voorstel === null) throw new Error('Geen voorstel');
    return voorstel.nummer;
  };

  it('van voorstel tot intrekken: na goedkeuren staat de "uit" gepland, met beide namen in de geschiedenis en de audit', async () => {
    const wie: Beheerder = { ...BRAM, id: id('u-voorsteller') };
    const ingangsdag = straks();
    const nummer = await stelVoor(wie, ingangsdag);
    expect((await stand()).gepland).toEqual([]);
    const { open } = await goedkeuren().bekijken(GIJS);
    expect(open.find((v) => v.nummer === nummer)).toMatchObject({ waarom: WAAROM, door: { id: wie.id }, eigen: false });
    await expect(goedkeuren().keurGoed({ ...wie, rollen: ['beheerder', 'goedkeurder'] }, nummer)).rejects.toEqual(
      new BeheerGeweigerd('eigen voorstel'),
    );
    const beslist = await goedkeuren().keurGoed(GIJS, nummer);
    expect(beslist).toMatchObject({ status: 'goedgekeurd', afgehandeld: { door: { id: GIJS.id, naam: null } } });
    const daarna = await stand();
    expect(daarna.gepland).toEqual([{ ingangsdag, aan: false, intrekken: 'direct' }]);
    expect(daarna.wijzigingen[0]).toMatchObject({
      aan: false,
      door: { id: GIJS.id },
      voorstel: { door: { id: wie.id, naam: null }, waarom: WAAROM },
    });
    const weg = await controles().trekIn(wie, CONTROLE, { ingangsdag, versie: daarna.versie });
    expect([weg.aan, weg.gepland]).toEqual([true, []]);

    const audit = await vd
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype', 'doel'])
      .where('actor', 'in', [wie.id, GIJS.id])
      .where((eb) => eb.or([eb('object_id', '=', String(nummer)), eb('handeling', '=', 'toevoegen')]))
      .orderBy('id')
      .execute();
    expect(audit.map((r) => [r.actor === wie.id ? 'wie' : 'gijs', r.handeling, r.objecttype, r.doel])).toEqual([
      ['wie', 'voorstellen', 'voorstel', 'inrichting beheren'],
      ['gijs', 'raadplegen', 'voorstel', 'inrichting goedkeuren'],
      ['wie', 'goedkeuren geweigerd', 'voorstel', 'inrichting goedkeuren'],
      ['gijs', 'goedkeuren', 'voorstel', 'inrichting goedkeuren'],
      ['gijs', 'toevoegen', 'controle', 'inrichting goedkeuren'],
      ['wie', 'toevoegen', 'controle', 'inrichting beheren'],
    ]);
  });

  it('twee goedkeurders tegelijk: één oordeel telt (LES-0015)', async () => {
    const nummer = await stelVoor(BRAM, straks());
    const uitkomsten = await Promise.allSettled([
      goedkeuren().wijsAf(GIJS, nummer, 'Synthetisch'),
      goedkeuren().wijsAf({ ...GIJS, id: id('u-greet') }, nummer, 'Synthetisch'),
    ]);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('al afgehandeld'),
    ]);
  });

  it('twee beheerders tegelijk: hoogstens één open voorstel per controle', async () => {
    const { versie } = await stand();
    const wens = { controle: CONTROLE, soort: 'uitzetten', ingangsdag: straks(), versie, waarom: WAAROM } as const;
    const uitkomsten = await Promise.allSettled(
      ['u-een', 'u-twee'].map((naam) => controles().stelVoor({ ...BRAM, id: id(naam) }, wens)),
    );
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('al een voorstel'),
    ]);
    const nummer = (await stand()).voorstel?.nummer ?? 0;
    expect((await controles().trekVoorstelIn(BRAM, nummer)).voorstel?.status).toBe('ingetrokken');
  });

  it('Heuvelstad ziet en beoordeelt niets van Vlietdorp (BE-S2)', async () => {
    const nummer = await stelVoor(BRAM, straks());
    const buur: Beheerder = { ...GIJS, gemeente: LOTTE.gemeente };
    const { open } = await goedkeuren().bekijken(buur);
    expect(open.filter((v) => v.door.id === BRAM.id)).toEqual([]);
    await controles().trekVoorstelIn(BRAM, nummer);
  });
});

describe('nieuw beleid voor bijzondere bijstand, als teambeheer_<gemeente> (R-080, ADR-0052)', () => {
  // Zonder een team voor bijzondere bijstand heeft een gemeente geen beleid. Wat hier stond, komt na afloop terug.
  let inkomensteam: string | null = null;
  beforeAll(async () => {
    const rij = await vd.selectFrom('gemeente_instelling').select('inkomensteam').executeTakeFirstOrThrow();
    inkomensteam = rij.inkomensteam;
    const team = { id: 'inkomen', naam: 'Team Inkomen', domein: 'inkomen' as const };
    await vd
      .insertInto('team')
      .values(team)
      .onConflict((c) => c.doNothing())
      .execute();
    if (inkomensteam === null) await vd.updateTable('gemeente_instelling').set({ inkomensteam: team.id }).execute();
  });
  afterAll(() => vd.updateTable('gemeente_instelling').set({ inkomensteam }).execute());

  const nu = () => new Date().toISOString();
  const beleid = () => new BeleidBeheren(new BeheerOpslag(databases), nu);
  const goedkeuren = () => new VoorstellenGoedkeuren(new BeheerOpslag(databases), nu);
  const GIJS: Beheerder = { ...BRAM, id: id('u-gijs'), rollen: ['goedkeurder'] };
  const WAAROM = 'Synthetisch: een proef.';
  // Eén maand, ver genoeg vooruit: een ander heeft daar geen aanvragen. Zo blijft ook het beleid van andere tests staan.
  const straks = () => {
    const [jaar, maand] = [2100 + randomInt(7000), randomInt(12)];
    const dag = (d: Date) => d.toISOString().slice(0, 10) as Kalenderdatum;
    return {
      ingangsdag: dag(new Date(Date.UTC(jaar, maand, 1))),
      laatsteDag: dag(new Date(Date.UTC(jaar, maand + 1, 0))),
    };
  };
  const eenWens = (): Beleidswens => {
    const { ingangsdag, laatsteDag } = straks();
    return {
      vrijgesteldPercentage: 11_000,
      draagkrachtpercentage: 3000,
      draagkrachtperiode: 12,
      drempelbedragToepassen: false,
      eigenDrempelbedrag: null,
      aanvraagtermijn: 6,
      bron: `Beleidsregels ${run} (synthetisch)`,
      ingangsdag,
      laatsteDag,
    };
  };
  const stand = async () => {
    const { beleid: van } = await beleid().bekijken(BRAM);
    if (van === null) throw new Error('Geen beleid');
    return van;
  };
  const stelVoor = async (wie: Beheerder, wens: Beleidswens) => {
    const { voorstel } = await beleid().stelVoor(wie, { beleid: wens, versie: (await stand()).versie, waarom: WAAROM });
    if (voorstel === null) throw new Error('Geen voorstel');
    return voorstel.nummer;
  };

  it('van voorstel tot nieuw beleid: pas na goedkeuren staan de zes rijen er, met beide namen in de geschiedenis en de audit', async () => {
    const wie: Beheerder = { ...BRAM, id: id('u-beleid') };
    const wens = eenWens();
    const eerst = await stand();
    const nummer = await stelVoor(wie, wens);
    expect(await stand()).toMatchObject({ versie: eerst.versie, perioden: eerst.perioden });
    const { open } = await goedkeuren().bekijken(GIJS);
    expect(open.find((v) => v.nummer === nummer)).toMatchObject({ soort: 'beleid', waarom: WAAROM, eigen: false });
    await expect(goedkeuren().keurGoed({ ...wie, rollen: ['beheerder', 'goedkeurder'] }, nummer)).rejects.toEqual(
      new BeheerGeweigerd('eigen voorstel'),
    );
    expect(await goedkeuren().keurGoed(GIJS, nummer)).toMatchObject({ soort: 'beleid', status: 'goedgekeurd' });

    const daarna = await stand();
    expect(daarna.versie).toBeGreaterThan(eerst.versie);
    expect(daarna.perioden.find((p) => p.vanaf === wens.ingangsdag)?.beleid).toMatchObject({
      vrijgesteldPercentage: 11_000,
      draagkrachtpercentage: 3000,
      aanvraagtermijn: 6,
    });
    expect(daarna.wijzigingen[0]).toMatchObject({
      ingangsdag: wens.ingangsdag,
      bron: wens.bron,
      door: { id: GIJS.id },
      voorstel: { door: { id: wie.id, naam: null }, waarom: WAAROM },
    });
    const audit = await vd
      .selectFrom('audit')
      .select(['actor', 'handeling', 'objecttype'])
      .distinct()
      .where('actor', 'in', [wie.id, GIJS.id])
      .where('objecttype', '=', 'parameter')
      .where('handeling', '=', 'toevoegen')
      .execute();
    expect(audit).toEqual([{ actor: GIJS.id, handeling: 'toevoegen', objecttype: 'parameter' }]);
  });

  it('twee goedkeurders tegelijk: het beleid komt er één keer (LES-0015)', async () => {
    const wens = eenWens();
    const nummer = await stelVoor(BRAM, wens);
    const uitkomsten = await Promise.allSettled([
      goedkeuren().keurGoed(GIJS, nummer),
      goedkeuren().keurGoed({ ...GIJS, id: id('u-greet') }, nummer),
    ]);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('al afgehandeld'),
    ]);
    const rijen = await vd
      .selectFrom('parameter')
      .select('naam')
      .where('voorstel', '=', String(nummer))
      .where('naam', '=', 'draagkrachtpercentage')
      .execute();
    expect(rijen).toHaveLength(1);
  });

  it('twee beheerders tegelijk: hoogstens één open voorstel over het beleid', async () => {
    const { versie } = await stand();
    const uitkomsten = await Promise.allSettled(
      ['u-een', 'u-twee'].map((naam) =>
        beleid().stelVoor({ ...BRAM, id: id(naam) }, { beleid: eenWens(), versie, waarom: WAAROM }),
      ),
    );
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('al een voorstel'),
    ]);
    const nummer = (await stand()).voorstel?.nummer ?? 0;
    expect((await beleid().trekVoorstelIn(BRAM, nummer)).voorstel?.status).toBe('ingetrokken');
  });
});

describe('het aanbod, als teambeheer_<gemeente> (R-075, ADR-0052)', () => {
  const aanbod = (d: GemeenteDatabases = databases) =>
    new AanbodBeheren(new BeheerOpslag(d), () => new Date().toISOString(), randomUUID);
  const overDagen = (dagen: number) => dagInNederland(new Date(Date.now() + dagen * 86_400_000).toISOString());
  const straks = () => overDagen(3000 + randomInt(100_000));
  const auditVan = (actor: string) =>
    vd
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id'])
      .where('actor', '=', actor)
      .where('doel', '=', 'inrichting beheren')
      .orderBy('id')
      .execute();
  const eenBeheerder = (naam: string): Beheerder => ({ ...BRAM, id: id(naam) });
  const agbCode = () => String(randomInt(10_000_000, 99_999_999));
  const nieuweAanbieder = async (wie: Beheerder) => {
    const naam = `Aanbieder ${randomUUID().slice(0, 8)} (synthetisch)`;
    const uit = await aanbod().wijzig(wie, { soort: 'aanbieder toevoegen', naam, agbCode: agbCode() });
    return { naam, ...uit };
  };

  it('een aanbieder en een voorziening met een product, van toevoegen tot intrekken; de geschiedenis en de audit noemen de beheerder', async () => {
    const wie = eenBeheerder('u-aanbod');
    const aanbieder = await nieuweAanbieder(wie);
    const [dag, naam] = [straks(), `proefvoorziening ${run}`];
    const product = { aanbieder: aanbieder.id, categorie: '07', code: 'PR07' };
    const voorziening = await aanbod().wijzig(wie, {
      soort: 'voorziening toevoegen',
      naam,
      ...product,
      ingangsdag: dag,
    });
    const van: Productvan = { domein: 'wmo', voorziening: voorziening.id };
    await aanbod().wijzig(wie, {
      soort: 'product wijzigen',
      voorziening: voorziening.id,
      ...product,
      ingangsdag: overDagen(0),
    });
    await aanbod().wijzig(wie, { soort: 'laatste dag product', van, laatsteDag: overDagen(30) });
    await aanbod().wijzig(wie, { soort: 'geplande wijziging intrekken', van, ingangsdag: dag });

    const { aanbieders, voorzieningen, wijzigingen } = await aanbod().bekijken(wie);
    expect(aanbieders.find((a) => a.id === aanbieder.id)).toMatchObject({ naam: aanbieder.naam, laatsteDag: null });
    expect(voorzieningen.find((v) => v.id === voorziening.id)).toEqual({
      id: voorziening.id,
      naam,
      aangevraagd: false,
      nu: { ...product, laatsteDag: overDagen(30) },
      gepland: [],
    });
    const rij = { onderdeel: 'product', voorziening: voorziening.id, aanbieder: aanbieder.id, door: { id: wie.id } };
    expect(wijzigingen.slice(0, 6)).toMatchObject([
      { ...rij, soort: 'ingetrokken', ingangsdag: dag },
      { ...rij, soort: 'toegevoegd', ingangsdag: overDagen(0), laatsteDag: overDagen(30) },
      { ...rij, soort: 'toegevoegd', ingangsdag: overDagen(0), laatsteDag: null },
      { ...rij, soort: 'toegevoegd', ingangsdag: dag, code: 'PR07' },
      { onderdeel: 'voorziening', soort: 'toegevoegd', naam },
      { onderdeel: 'aanbieder', soort: 'toegevoegd', naam: aanbieder.naam },
    ]);
    const nummer = expect.stringMatching(new RegExp(`^${voorziening.id}/\\d+$`)) as string;
    const vastgelegd = { handeling: 'toevoegen', objecttype: 'voorziening_product', object_id: nummer };
    expect(await auditVan(wie.id)).toEqual([
      { handeling: 'toevoegen', objecttype: 'aanbieder', object_id: aanbieder.id },
      { handeling: 'toevoegen', objecttype: 'voorziening', object_id: voorziening.id },
      ...[1, 2, 3, 4].map(() => vastgelegd),
      { handeling: 'raadplegen', objecttype: 'aanbod', object_id: 'aanbod' },
      { handeling: 'geschiedenis raadplegen', objecttype: 'aanbod', object_id: 'aanbod' },
    ]);
  });

  it('een aanbieder krijgt een andere naam en een laatste dag, en die gaat weer weg', async () => {
    const wie = eenBeheerder('u-aanbieder');
    const { id: aanbieder } = await nieuweAanbieder(wie);
    const stand = async () => (await aanbod().bekijken(wie)).aanbieders.find((a) => a.id === aanbieder);
    await aanbod().wijzig(wie, { soort: 'aanbieder hernoemen', aanbieder, naam: 'Aanbieder Hernoemd (synthetisch)' });
    await aanbod().wijzig(wie, { soort: 'laatste dag aanbieder', aanbieder, laatsteDag: overDagen(0) });
    expect(await stand()).toMatchObject({ naam: 'Aanbieder Hernoemd (synthetisch)', laatsteDag: overDagen(0) });
    await aanbod().wijzig(wie, { soort: 'laatste dag aanbieder', aanbieder, laatsteDag: null });
    expect(await stand()).toMatchObject({ laatsteDag: null });
  });

  it('Jeugd: een nieuw product met een ingangsdag; vooruitkijken legt niets vast', async () => {
    const wie = eenBeheerder('u-jeugdproduct');
    const { id: aanbieder } = await nieuweAanbieder(wie);
    const ingangsdag = straks();
    const wijziging = { soort: 'jeugdproduct wijzigen', aanbieder, code: 'PJ45', ingangsdag } as const;
    const stand = async () => (await aanbod().bekijken(wie)).jeugdproducten?.find((p) => p.aanbieder === aanbieder);
    // Jeugd staat uit in de testgegevens: dan kan het niet. Daarna krijgt Jeugd een team, en weer wat er stond.
    const team = await nieuwTeam('Team Jeugdproduct', 'jeugd');
    const { jeugdteam: was } = await vd.selectFrom('gemeente_instelling').select('jeugdteam').executeTakeFirstOrThrow();
    const zetTeam = (jeugdteam: string | null) => vd.updateTable('gemeente_instelling').set({ jeugdteam }).execute();
    await zetTeam(null);
    await expect(aanbod().wijzig(wie, wijziging)).rejects.toEqual(new BeheerGeweigerd('domein staat uit'));
    await zetTeam(team);
    try {
      expect(await aanbod().gevolgen(wie, wijziging)).toEqual({ vervallen: 0, zonderBesluit: null });
      expect(await stand()).toBeUndefined();
      await aanbod().wijzig(wie, wijziging);
      expect(await stand()).toMatchObject({ nu: null, gepland: [{ ingangsdag, categorie: '45', code: 'PJ45' }] });
      await aanbod().wijzig(wie, {
        soort: 'geplande wijziging intrekken',
        van: { domein: 'jeugd', aanbieder },
        ingangsdag,
      });
      expect(await stand()).toMatchObject({ nu: null, gepland: [] });
    } finally {
      await zetTeam(was);
    }
  });

  it('een weigering geeft een auditregel, en er komt niets bij', async () => {
    const wie = eenBeheerder('u-geweigerd');
    const wijziging = {
      soort: 'product wijzigen',
      voorziening: 'begeleiding',
      aanbieder: 'aanbieder-vlietdorp',
      categorie: '02',
      code: 'PROEF',
      ingangsdag: overDagen(-1),
    } as const;
    await expect(aanbod().wijzig(wie, wijziging)).rejects.toEqual(new BeheerGeweigerd('dag in het verleden'));
    expect(await auditVan(wie.id)).toEqual([
      { handeling: 'product wijzigen geweigerd', objecttype: 'aanbod', object_id: 'begeleiding' },
    ]);
  });

  it('twee keer dezelfde AGB-code tegelijk: één aanbieder, de ander hoort waarom niet (LES-0015)', async () => {
    const wie = eenBeheerder('u-dubbel');
    const wijziging = {
      soort: 'aanbieder toevoegen',
      naam: 'Aanbieder Dubbel (synthetisch)',
      agbCode: agbCode(),
    } as const;
    const uitkomsten = await Promise.allSettled([1, 2].map(() => aanbod().wijzig(wie, wijziging)));
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new BeheerGeweigerd('agb-code bestaat al'),
    ]);
  });

  it('Heuvelstad ziet en verandert niets van Vlietdorp (BE-S2)', async () => {
    const { id: aanbieder, naam } = await nieuweAanbieder(BRAM);
    expect(JSON.stringify(await aanbod().bekijken(LOTTE))).not.toContain(naam);
    const wijziging = { soort: 'aanbieder hernoemen', aanbieder, naam: 'Overgenomen' } as const;
    await expect(aanbod().wijzig(LOTTE, wijziging)).rejects.toBeInstanceOf(NietGevonden);
  });
});
