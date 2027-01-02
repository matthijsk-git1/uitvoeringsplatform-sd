import { randomInt, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Audittrail } from '../audit/audittrail.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { TESTNUMMER_ZONDER_ELFPROEF, vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { MeldingOpslag } from '../wmo-melding/adapters/database/melding-opslag.js';
import { STANDAARDTEAM } from './migraties/0004-team.js';
import { migreerAlleGemeenten } from './migreer.js';

// Synthetische gegevens; vaste datums (peildatum), nooit de systeemklok.
const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);

let databases: GemeenteDatabases;

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
});

afterAll(async () => {
  await databases.onModuleDestroy();
});

describe('migraties', () => {
  it('zijn idempotent: een tweede run in elke gemeente verandert niets', async () => {
    const uitkomst = await migreerAlleGemeenten(configuratie, leesBeheerConfiguratie(process.env));

    expect(uitkomst).toEqual(
      configuratie.gemeenten.map((g) => ({ gemeente: g.gemeente, uitgevoerd: [], fout: undefined })),
    );
  });
});

describe('scheiding tussen gemeenten', () => {
  it('een melding van Vlietdorp staat in Vlietdorp en niet in Heuvelstad', async () => {
    const opslag = new MeldingOpslag(databases);
    const id = `M-test-${randomUUID()}`;

    await opslag.opslaan(vlietdorp, {
      id,
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'consulent-fatima',
      team: STANDAARDTEAM,
    });

    expect(await opslag.haal(vlietdorp, id)).toEqual({
      id,
      zaaknummer: expect.stringMatching(/^\d{4}-\d{6}$/),
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'consulent-fatima',
      status: 'nieuw',
      team: STANDAARDTEAM,
      // Nog geen verslag verstrekt (R-013; voor de termijnstatus, besluit 9).
      eersteVerstrekking: null,
      // Nog geen aanvraag (R-025; voor de lopende termijn, R-027).
      aanvraagdatum: null,
      // Geen open taak (ADR-0038, optie 6A; voor de teamwerkvoorraad).
      openTaak: false,
      // Geen uitstel (R-089; voor de lopende termijn).
      uitstel: [],
      // Niet doorgestuurd en niet gesloten (R-091, R-092).
      gesloten: false,
    });
    expect(await opslag.haal(heuvelstad, id)).toBeUndefined();
  });

  it('elke verbinding draait als de app-rol van de eigen gemeente', async () => {
    const rol = async (gemeente: GemeenteId) =>
      (
        await sql<{ rol: string; db: string }>`select current_user as rol, current_database() as db`.execute(
          databases.voor(gemeente),
        )
      ).rows[0];

    expect(await rol(vlietdorp)).toEqual({ rol: 'app_vlietdorp', db: 'gemeente_vlietdorp' });
    expect(await rol(heuvelstad)).toEqual({ rol: 'app_heuvelstad', db: 'gemeente_heuvelstad' });
  });
});

describe('de rol teambeheer_<gemeente> (ADR-0035, migratie 0027)', () => {
  it('verbindt alleen met de eigen gemeente (BE-S2)', async () => {
    const { rows } = await sql<{ rol: string; db: string; mag: boolean }>`
      select r as rol, d as db, has_database_privilege(r, d, 'CONNECT') as mag
      from unnest(array['teambeheer_vlietdorp', 'teambeheer_heuvelstad']) r,
        unnest(array['gemeente_vlietdorp', 'gemeente_heuvelstad']) d
      order by r, d`.execute(databases.voor(vlietdorp));
    expect(rows).toEqual([
      { rol: 'teambeheer_heuvelstad', db: 'gemeente_heuvelstad', mag: true },
      { rol: 'teambeheer_heuvelstad', db: 'gemeente_vlietdorp', mag: false },
      { rol: 'teambeheer_vlietdorp', db: 'gemeente_heuvelstad', mag: false },
      { rol: 'teambeheer_vlietdorp', db: 'gemeente_vlietdorp', mag: true },
    ]);
  });
});

describe('de rol ketenverzender_<gemeente> (ADR-0038, migratie 0032)', () => {
  it('verbindt alleen met de eigen gemeente', async () => {
    const { rows } = await sql<{ rol: string; db: string; mag: boolean }>`
      select r as rol, d as db, has_database_privilege(r, d, 'CONNECT') as mag
      from unnest(array['ketenverzender_vlietdorp', 'ketenverzender_heuvelstad']) r,
        unnest(array['gemeente_vlietdorp', 'gemeente_heuvelstad']) d
      order by r, d`.execute(databases.voor(vlietdorp));
    expect(rows).toEqual([
      { rol: 'ketenverzender_heuvelstad', db: 'gemeente_heuvelstad', mag: true },
      { rol: 'ketenverzender_heuvelstad', db: 'gemeente_vlietdorp', mag: false },
      { rol: 'ketenverzender_vlietdorp', db: 'gemeente_heuvelstad', mag: false },
      { rol: 'ketenverzender_vlietdorp', db: 'gemeente_vlietdorp', mag: true },
    ]);
  });
});

describe('de rol vernietiger_<gemeente> (ADR-0041, migratie 0038)', () => {
  it('verbindt alleen met de eigen gemeente', async () => {
    const { rows } = await sql<{ rol: string; db: string; mag: boolean }>`
      select r as rol, d as db, has_database_privilege(r, d, 'CONNECT') as mag
      from unnest(array['vernietiger_vlietdorp', 'vernietiger_heuvelstad']) r,
        unnest(array['gemeente_vlietdorp', 'gemeente_heuvelstad']) d
      order by r, d`.execute(databases.voor(vlietdorp));
    expect(rows).toEqual([
      { rol: 'vernietiger_heuvelstad', db: 'gemeente_heuvelstad', mag: true },
      { rol: 'vernietiger_heuvelstad', db: 'gemeente_vlietdorp', mag: false },
      { rol: 'vernietiger_vlietdorp', db: 'gemeente_heuvelstad', mag: false },
      { rol: 'vernietiger_vlietdorp', db: 'gemeente_vlietdorp', mag: true },
    ]);
  });
});

describe('de rol betaler_<gemeente> (ADR-0050, migratie 0103)', () => {
  it('verbindt alleen met de eigen gemeente', async () => {
    const { rows } = await sql<{ rol: string; db: string; mag: boolean }>`
      select r as rol, d as db, has_database_privilege(r, d, 'CONNECT') as mag
      from unnest(array['betaler_vlietdorp', 'betaler_heuvelstad']) r,
        unnest(array['gemeente_vlietdorp', 'gemeente_heuvelstad']) d
      order by r, d`.execute(databases.voor(vlietdorp));
    expect(rows).toEqual([
      { rol: 'betaler_heuvelstad', db: 'gemeente_heuvelstad', mag: true },
      { rol: 'betaler_heuvelstad', db: 'gemeente_vlietdorp', mag: false },
      { rol: 'betaler_vlietdorp', db: 'gemeente_heuvelstad', mag: false },
      { rol: 'betaler_vlietdorp', db: 'gemeente_vlietdorp', mag: true },
    ]);
  });
});

describe('teams (ADR-0020, afgedwongen door de database)', () => {
  it('een melding zonder team wordt geweigerd', async () => {
    const id = `M-test-${randomUUID()}`;
    await expect(
      sql`insert into melding (id, meldingsdatum) values (${id}, '2026-11-02')`.execute(databases.voor(vlietdorp)),
    ).rejects.toThrow(/null value in column "team"/);
  });

  it('een melding bij een onbekend team wordt geweigerd', async () => {
    const opslag = new MeldingOpslag(databases);
    await expect(
      opslag.opslaan(vlietdorp, {
        id: `M-test-${randomUUID()}`,
        meldingsdatum: '2026-11-02',
        toegewezenAan: null,
        team: 'bestaat-niet',
      }),
    ).rejects.toThrow(/melding_team_fk/);
  });

  it('de app-rol kan teams, lidmaatschappen en medewerkers lezen', async () => {
    const team = await databases
      .voor(vlietdorp)
      .selectFrom('team')
      .selectAll()
      .where('id', '=', STANDAARDTEAM)
      .execute();
    expect(team).toEqual([{ id: STANDAARDTEAM, naam: 'Standaardteam', domein: 'wmo' }]);
    await expect(databases.voor(vlietdorp).selectFrom('teamlid').selectAll().execute()).resolves.toBeDefined();
    await expect(databases.voor(vlietdorp).selectFrom('medewerker').selectAll().execute()).resolves.toBeDefined();
  });
});

describe('personen en betrokkenheden (ADR-0024, afgedwongen door de database)', () => {
  async function herkomst(gemeente: GemeenteId, soort: 'digid' | 'brp' | 'invoer'): Promise<string> {
    const { id } = await databases
      .voor(gemeente)
      .insertInto('herkomst')
      .values({ soort })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  }

  async function persoon(gemeente: GemeenteId, bsn: string | null): Promise<string> {
    const { id } = await databases
      .voor(gemeente)
      .insertInto('persoon')
      .values({
        bsn,
        bsn_herkomst: bsn === null ? null : await herkomst(gemeente, 'digid'),
        achternaam: 'Jansen',
        geboortedatum: '1985-02-14',
        gegevens_herkomst: await herkomst(gemeente, 'brp'),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  }

  // Sinds migratie 0022 haalt elk BSN in `persoon` de elfproef. Deze tests schrijven rechtstreeks in een database die
  // blijft staan, met een unieke sleutel op het BSN: ze nemen een gereserveerd testnummer dat nog in geen van beide
  // gemeenten bij een persoon staat (bsn.testhulp.ts). Een test gebruikt hoogstens vijf nummers per run.
  const genomen = new Set<string>();
  async function vrijTestnummer(): Promise<string> {
    const reeks = vrijeTestnummers();
    const bezet = new Set(genomen);
    for (const gemeente of [vlietdorp, heuvelstad]) {
      const rijen = await databases
        .voor(gemeente)
        .selectFrom('persoon')
        .select('bsn')
        .where('bsn', 'in', reeks)
        .execute();
      for (const { bsn } of rijen) if (bsn !== null) bezet.add(bsn);
    }
    const vrij = reeks.filter((bsn) => !bezet.has(bsn));
    const bsn = vrij[randomInt(vrij.length)];
    if (bsn === undefined) {
      throw new Error('De vrije testnummers zijn op in deze database. Gooi de lokale database weg: pnpm infra:down');
    }
    genomen.add(bsn);
    return bsn;
  }

  async function melding(gemeente: GemeenteId): Promise<string> {
    const id = `M-test-${randomUUID()}`;
    await new MeldingOpslag(databases).opslaan(gemeente, {
      id,
      meldingsdatum: '2026-10-20',
      toegewezenAan: null,
      team: STANDAARDTEAM,
    });
    return id;
  }

  it('één persoon per BSN in een gemeente (P4)', async () => {
    const bsn = await vrijTestnummer();
    await persoon(vlietdorp, bsn);

    await expect(persoon(vlietdorp, bsn)).rejects.toThrow(/persoon_bsn_key/);
  });

  it('hetzelfde BSN in een andere gemeente is een andere persoon, en daar niet te zien (RG1)', async () => {
    const bsn = await vrijTestnummer();
    const inVlietdorp = await persoon(vlietdorp, bsn);
    const inHeuvelstad = await persoon(heuvelstad, bsn);

    expect(inHeuvelstad).not.toBe(inVlietdorp);
    const gezien = await databases
      .voor(heuvelstad)
      .selectFrom('persoon')
      .select('id')
      .where('id', '=', inVlietdorp)
      .execute();
    expect(gezien).toEqual([]);
  });

  it('een BSN zonder herkomst, geen negen cijfers of zonder elfproef wordt geweigerd (P2)', async () => {
    const gegevens = await herkomst(vlietdorp, 'brp');
    const zonderHerkomst = databases
      .voor(vlietdorp)
      .insertInto('persoon')
      .values({ bsn: await vrijTestnummer(), bsn_herkomst: null, gegevens_herkomst: gegevens })
      .execute();
    await expect(zonderHerkomst).rejects.toThrow(/persoon_bsn_met_herkomst/);
    await expect(persoon(vlietdorp, '12345678')).rejects.toThrow(/persoon_bsn_negen_cijfers/);
    // Migratie 0022: negen cijfers die de elfproef niet halen, zijn geen BSN (R-006, B-034).
    await expect(persoon(vlietdorp, TESTNUMMER_ZONDER_ELFPROEF)).rejects.toThrow(/persoon_bsn_elfproef/);
  });

  it('precies één cliënt per melding; een melder namens ernaast kan (P3)', async () => {
    const id = await melding(vlietdorp);
    const koppelherkomst = await herkomst(vlietdorp, 'digid');
    const betrokkenheid = async (persoonId: string, rol: string) =>
      databases
        .voor(vlietdorp)
        .insertInto('betrokkenheid')
        .values({ melding: id, persoon: persoonId, rol, koppelgrond: 'gelijk BSN', koppelherkomst })
        .execute();

    await betrokkenheid(await persoon(vlietdorp, await vrijTestnummer()), 'cliënt');
    await betrokkenheid(await persoon(vlietdorp, await vrijTestnummer()), 'melder namens');

    await expect(betrokkenheid(await persoon(vlietdorp, await vrijTestnummer()), 'cliënt')).rejects.toThrow(
      /betrokkenheid_een_client/,
    );
    await expect(betrokkenheid(await persoon(vlietdorp, null), 'mantelzorger')).rejects.toThrow(
      /betrokkenheid_rol_geldig/,
    );
  });

  it.each([
    ['een persoon wijzigen', sql`update persoon set achternaam = 'gewijzigd'`],
    ['een persoon verwijderen', sql`delete from persoon`],
    ['een betrokkenheid wijzigen', sql`update betrokkenheid set rol = 'cliënt'`],
    ['een betrokkenheid verwijderen', sql`delete from betrokkenheid`],
    ['een herkomst wijzigen', sql`update herkomst set soort = 'brp'`],
    ['een taak verwijderen', sql`delete from taak`],
    ['een meldingsdatum wijzigen (R-001, GC-050)', sql`update melding set meldingsdatum = '2026-01-05'`],
    ['een ontvangsttijdstip wijzigen (R-001, GC-050)', sql`update melding set ontvangen_op = now()`],
  ])('de app-rol mag niet: %s (nooit stil bijwerken, P4)', async (_omschrijving, opdracht) => {
    await expect(opdracht.execute(databases.voor(vlietdorp))).rejects.toThrow(/permission denied/);
  });
});

describe('audittrail is append-only (afgedwongen door de database)', () => {
  it('de app-rol kan een auditregel schrijven en lezen', async () => {
    const objectId = `M-test-${randomUUID()}`;

    await new Audittrail(databases).schrijf(vlietdorp, {
      actor: 'consulent-fatima',
      actortype: 'medewerker',
      handeling: 'raadplegen',
      objecttype: 'melding',
      objectId,
      doel: 'onderzoek',
    });

    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .selectAll()
      .where('object_id', '=', objectId)
      .execute();
    expect(regels).toHaveLength(1);
    expect(regels[0]).toMatchObject({
      gemeente: 'vlietdorp',
      actor: 'consulent-fatima',
      actortype: 'medewerker',
      handeling: 'raadplegen',
      doel: 'onderzoek',
    });
  });

  it('zonder actortype is het beheer (de beheerscripts), een onbekend actortype wordt geweigerd (ADR-0025)', async () => {
    const objectId = `M-test-${randomUUID()}`;
    const db = databases.voor(vlietdorp);

    await sql`insert into audit (gemeente, actor, handeling, objecttype, object_id, doel)
      values ('vlietdorp', 'beheerscript', 'raadplegen', 'database', ${objectId}, 'test')`.execute(db);
    const regel = await db.selectFrom('audit').select('actortype').where('object_id', '=', objectId).executeTakeFirst();
    expect(regel).toEqual({ actortype: 'beheer' });

    await expect(
      sql`insert into audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
        values ('vlietdorp', 'x', 'robot', 'raadplegen', 'melding', ${objectId}, 'test')`.execute(db),
    ).rejects.toThrow(/audit_actortype_geldig/);
  });

  it.each([
    ['UPDATE op audit', sql`update audit set doel = 'gewijzigd'`],
    ['DELETE op audit', sql`delete from audit`],
    ['TRUNCATE op audit', sql`truncate audit`],
    ['DELETE op melding', sql`delete from melding`],
    ['een team aanmaken', sql`insert into team (id, naam) values ('indringer', 'Indringer')`],
    ['een team wijzigen', sql`update team set naam = 'gewijzigd'`],
    [
      'een lidmaatschap aanmaken',
      sql`insert into teamlid (team, medewerker, rol) values ('standaard', 'x', 'teamleider')`,
    ],
    ['een lidmaatschap verwijderen', sql`delete from teamlid`],
    // ADR-0034: de naam van een medewerker zet de beheerrol, de app-rol leest hem alleen.
    [
      'een medewerker met een naam aanmaken',
      sql`insert into medewerker (id, weergavenaam) values ('indringer', 'Indringer Synthetisch')`,
    ],
    ['de naam van een medewerker wijzigen', sql`update medewerker set weergavenaam = 'gewijzigd'`],
    ['een medewerker verwijderen', sql`delete from medewerker`],
    ['alle medewerkers leegmaken', sql`truncate medewerker`],
    // Migratie 0127: de naam van een beheerder is alleen voor het beheer.
    ['de namen van beheerders lezen', sql`select * from beheerdernaam`],
    // Migratie 0128: een teller gaat omhoog, en verandert niet in iets anders. Aan- en uitzetten is voor het beheer.
    ['een teller onder een andere naam zetten', sql`update gebruiksteller set onderwerp = 'gewijzigd'`],
    ['het tellen aanzetten', sql`update gemeente_instelling set gebruik_tellen = true`],
    // AUD-018, migratie 0070: wie ooit inlogde, kan de app-rol toevoegen, niet wijzigen of weghalen.
    ['wie ooit inlogde wijzigen', sql`update ooit_ingelogd set medewerker = 'gewijzigd'`],
    ['wie ooit inlogde verwijderen', sql`delete from ooit_ingelogd`],
    // ADR-0035, migratie 0026: de geschiedenis schrijft alleen de trigger; de app-rol leest haar ook niet.
    ['de geschiedenis van teams lezen', sql`select * from team_geschiedenis`],
    ['de geschiedenis van lidmaatschappen lezen', sql`select * from teamlid_geschiedenis`],
    ['de geschiedenis van medewerkers lezen', sql`select * from medewerker_geschiedenis`],
    [
      'de geschiedenis zelf schrijven',
      sql`select teambeheer_schrijven('team', 'toevoegen', 'x', 'beheer', 'toegang inrichten', '{}'::jsonb)`,
    ],
    // ADR-0051, migratie 0065: idem voor de inrichting.
    ['de geschiedenis van de inrichting lezen', sql`select * from inrichting_geschiedenis`],
    [
      'de geschiedenis van de inrichting zelf schrijven',
      sql`select inrichting_schrijven('aanbieder', 'x', 'verwijderen', 'x', 'beheer', 'inrichting beheren', '{}'::jsonb, null)`,
    ],
    [
      'een verdeelregel aanmaken (ADR-0027)',
      sql`insert into verdeelregel (id, versie, team, soort) values ('indringer', 1, 'standaard', 'caseload')`,
    ],
    ['een wijk in een verdeelregel wijzigen', sql`update verdeelregel_wijk set consulent = 'x'`],
    // R-081, migratie 0125: de tabel van het CBS komt er alleen met de beheerrol in.
    ['een adres in een andere wijk leggen', sql`update adreswijk set wijkcode = 'x'`],
    ['een wijk toevoegen', sql`insert into wijk (code, naam) values ('051899', 'Indringer')`],
    // R-082, migratie 0126: alleen de beheerder kiest het team van een wijk.
    ['een wijk aan een team koppelen', sql`insert into wijkteam (wijkcode, team) values ('051899', 'standaard')`],
    ['een ingelezen wijktabel aanmaken', sql`insert into wijktabel (peildatum, adressen) values ('2026-08-01', 1)`],
    // Sinds migratie 0076 legt de teamleider afwezigheid vast (AUD-069); van wie ze is en wanneer ze begint, wijzigt niemand.
    ['een afwezigheid van een ander maken', sql`update afwezigheid set medewerker = 'x'`],
    ['het begin van een afwezigheid wijzigen', sql`update afwezigheid set van = '2026-11-16'`],
    ['een toewijzing wijzigen (de geschiedenis groeit alleen)', sql`update toewijzing set consulent = 'x'`],
    ['een toewijzing verwijderen', sql`delete from toewijzing`],
    ['een signaal verwijderen', sql`delete from signaal`],
    ['een taak aan een andere melding hangen (R-010, ADR-0029)', sql`update taak set melding = 'x'`],
    ['een verstrekte versie wijzigen (ADR-0028)', sql`update verslagversie set verstrekt_aan = 'x'`],
    ['een onderwerp van een verstrekte versie wijzigen', sql`update versieonderwerp set inhoud = 'x'`],
    ['een verstrekte versie verwijderen', sql`delete from verslagversie`],
    ['een concept verwijderen', sql`delete from conceptonderwerp`],
    ['een verslag verwijderen', sql`delete from verslag`],
    ['een verslag aan een andere melding hangen', sql`update verslag set melding = 'x'`],
    ['een reactie wijzigen (ADR-0029)', sql`update reactie set over_verslag = 'klopt niet'`],
    ['een reactie verwijderen', sql`delete from reactie`],
    ['een correctieverzoek wijzigen (ADR-0029)', sql`update correctieverzoek set tekst = 'x'`],
    ['een correctieverzoek verwijderen', sql`delete from correctieverzoek`],
    ['een correctie anders afhandelen', sql`update correctieafhandeling set uitkomst = 'verwerkt'`],
    ['een correctieafhandeling verwijderen', sql`delete from correctieafhandeling`],
    ['een taak weer openen', sql`delete from taakafhandeling`],
    ['een taakafhandeling wijzigen', sql`update taakafhandeling set afgehandeld_door = 'x'`],
    ['een taak aan een ander correctieverzoek hangen', sql`update taak set correctieverzoek = 'x'`],
    ['een document wijzigen (ADR-0030)', sql`update document set objectversie = 'x'`],
    ['een document verwijderen', sql`delete from document`],
    ['een vrijgave intrekken', sql`delete from documentvrijgave`],
    ['een contactmoment wijzigen (R-019)', sql`update contactmoment set persoon = null`],
    ['een contactmoment verwijderen', sql`delete from contactmoment`],
    ['een contactmoment weer los van de melding maken', sql`delete from contactmomentmelding`],
    ['een bericht wijzigen (ADR-0031, Awb 2:25)', sql`update bericht set toegankelijk_op = now()`],
    ['een bericht verwijderen', sql`delete from bericht`],
    ['een voorkeur voor een kennisgeving wijzigen', sql`update kennisgevingvoorkeur set adres = null`],
    // KG9 (ADR-0031, aanvulling 2026-11-14): alleen het herstel, als beheerrol, zet een markering.
    [
      'een markering na een herstel toevoegen',
      sql`insert into kennisgeving_opnieuw_instellen (persoon, voorkeur, bericht, tijdstip)
        values ('P-x', null, 'B-x', now())`,
    ],
    ['een markering na een herstel wissen', sql`delete from kennisgeving_opnieuw_instellen`],
    ['een markering na een herstel verleggen', sql`update kennisgeving_opnieuw_instellen set voorkeur = null`],
    // E2 in docs/dreigingsmodel/verslag.md: instemming alleen lezen en toevoegen (migratie 0011, ADR-0028).
    ['instemming met het portaal aan een ander hangen (E2)', sql`update instemming_portaal set persoon = 'x'`],
    ['instemming met het portaal verplaatsen in de tijd', sql`update instemming_portaal set tijdstip = now()`],
    ['instemming met het portaal verwijderen', sql`delete from instemming_portaal`],
    ['alle instemmingen met het portaal leegmaken', sql`truncate instemming_portaal`],
    // ADR-0037, migratie 0029: aanvraag en beschikking groeien alleen; de instelling schrijft alleen de beheerrol.
    ['een aanvraag wijzigen (R-025)', sql`update aanvraag set aanvraagdatum = '2027-01-01'`],
    ['een aanvraag verwijderen', sql`delete from aanvraag`],
    ['een conceptbeschikking wijzigen (ADR-0037)', sql`update conceptbeschikking set motivering = 'x'`],
    ['een conceptbeschikking verwijderen', sql`delete from conceptbeschikking`],
    ['een aanbieding intrekken', sql`delete from aanbieding`],
    ['een toets wijzigen (R-029)', sql`update toets set uitkomst = 'goedgekeurd'`],
    ['een toets verwijderen', sql`delete from toets`],
    ['een beschikking wijzigen (R-030)', sql`update beschikking set dagtekening = '2027-01-01'`],
    ['een beschikking verwijderen', sql`delete from beschikking`],
    [
      'de toets van de gemeente uitzetten (R-029, R-078)',
      sql`insert into controle (controle, aan) values ('toets', false)`,
    ],
    ['een controle wijzigen (R-078)', sql`update controle set aan = false`],
    ['een controle verwijderen (R-078)', sql`delete from controle`],
    ['een instelling van de gemeente toevoegen', sql`insert into gemeente_instelling (enig) values (true)`],
    ['een voorziening toevoegen', sql`insert into voorziening (id, naam) values ('indringer', 'Indringer')`],
    ['een voorziening hernoemen', sql`update voorziening set naam = 'x'`],
    // ADR-0038, migratie 0032: de toewijzing en de wachtrij groeien alleen; de XML leest alleen de verzender, en
    // alleen de verzender voegt een poging of een retourbericht toe. De configuratie schrijft alleen de beheerrol.
    ['een toewijzing aan de aanbieder wijzigen (R-031)', sql`update toewijzing_aanbieder set toewijzingsnummer = 1`],
    ['een toewijzing aan de aanbieder verwijderen', sql`delete from toewijzing_aanbieder`],
    ['de XML van een uitgaand bericht lezen (ADR-0038, optie 3A)', sql`select inhoud from uitgaand_bericht`],
    ['een uitgaand bericht wijzigen (R-033)', sql`update uitgaand_bericht set identificatie = 'x'`],
    ['een uitgaand bericht verwijderen', sql`delete from uitgaand_bericht`],
    ['een aanwijzing voor de nagebootste keten lezen (migratie 0033)', sql`select * from nagebootste_keten_aanwijzing`],
    [
      'een aanwijzing voor de nagebootste keten toevoegen',
      sql`insert into nagebootste_keten_aanwijzing (aanvraag, gedrag) values ('x', 'afkeuren')`,
    ],
    [
      'een verzendpoging toevoegen',
      sql`insert into verzendpoging (bericht, volgnummer, tijdstip, uitkomst) values ('x', 1, now(), 'aangenomen')`,
    ],
    [
      'een retourbericht toevoegen (R-032)',
      sql`insert into retourbericht (bericht, uitkomst, identificatie_retour, dagtekening_retour, ontvangen_op)
        values ('x', 'goedgekeurd', 'x', '2027-01-01', now())`,
    ],
    ['een aanbieder toevoegen', sql`insert into aanbieder (id, naam, agb_code) values ('indringer', 'X', '00000009')`],
    ['een AGB-code wijzigen', sql`update aanbieder set agb_code = '00000009'`],
    ['een productcode wijzigen', sql`update voorziening_product set code = 'X'`],
    ['de gemeentecode wijzigen', sql`update gemeente_instelling set gemeentecode = '0000'`],
    // ADR-0042, migratie 0045: Jeugd groeit alleen, en wat de nagebootste gezagsbron zegt schrijft alleen de beheerrol.
    ['een aanvraag jeugdhulp wijzigen (R-037 van jeugd)', sql`update jeugdaanvraag set hulpvraag = 'x'`],
    ['een aanvraag jeugdhulp verwijderen', sql`delete from jeugdaanvraag`],
    ['een betrokkene bij Jeugd wijzigen', sql`update jeugdbetrokkenheid set persoon = 'x'`],
    [
      'een vaststelling van bevoegdheid wijzigen (R-039 van jeugd)',
      sql`update jeugdbevoegdheid set uitkomst = 'bevoegd'`,
    ],
    ['een vaststelling van bevoegdheid verwijderen', sql`delete from jeugdbevoegdheid`],
    // Migratie 0046 (R-041 van jeugd): wie een aanvraag had en wie haar oppakte, blijft staan.
    ['een toewijzing van Jeugd wijzigen', sql`update jeugdtoewijzing set consulent = 'x'`],
    ['een toewijzing van Jeugd verwijderen', sql`delete from jeugdtoewijzing`],
    ['een oppakking van Jeugd verwijderen', sql`delete from jeugdoppakking`],
    // Migratie 0047 (R-039 en R-040 van jeugd): een blokkade gaat alleen open met een nieuwe rij.
    ['een uitkomst over de andere ouder wijzigen', sql`update jeugdandereouder set uitkomst = 'x'`],
    ['een uitkomst over de andere ouder verwijderen', sql`delete from jeugdandereouder`],
    ['een blokkade wijzigen', sql`update jeugdblokkade set soort = 'opgeheven', reden = null`],
    ['een blokkade verwijderen', sql`delete from jeugdblokkade`],
    // Migratie 0048 (R-042 van jeugd): een eerdere versie blijft, en intrekken van een vrijgave bestaat niet.
    ['een beoordeling wijzigen', sql`update jeugdbeoordeling set hulpvraag = 'x'`],
    ['een beoordeling verwijderen', sql`delete from jeugdbeoordeling`],
    ['een document van Jeugd wijzigen', sql`update jeugddocument set soort = 'ander stuk'`],
    ['een document van Jeugd verwijderen', sql`delete from jeugddocument`],
    ['een vrijgave van Jeugd intrekken', sql`delete from jeugddocumentvrijgave`],
    [
      'een aanwijzing voor de nagebootste gezagsbron toevoegen',
      sql`insert into nagebootste_gezagsbron_aanwijzing (kind, antwoord) values ('Lg99_999', 'voogdij')`,
    ],
    ['een aanwijzing voor de nagebootste gezagsbron wijzigen', sql`delete from nagebootste_gezagsbron_aanwijzing`],
    ['een ander Jeugdteam instellen', sql`update gemeente_instelling set jeugdteam = null`],
    ['een tabel aanmaken', sql`create table indringer (id int)`],
  ])('de app-rol mag geen %s', async (_omschrijving, opdracht) => {
    await expect(opdracht.execute(databases.voor(vlietdorp))).rejects.toThrow(/permission denied/);
  });

  it('de app-rol mag geen tabel verwijderen', async () => {
    await expect(sql`drop table audit`.execute(databases.voor(vlietdorp))).rejects.toThrow(/must be owner/);
  });
});
