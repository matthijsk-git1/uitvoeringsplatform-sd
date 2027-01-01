import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Audittrail } from '../audit/audittrail.js';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';
import { StappenOpslag } from './adapters/database/stappen-opslag.js';
import { TeamOpslag } from './adapters/database/team-opslag.js';
import { StappenBekijken } from './application/stappen-bekijken.js';
import { STAPPEN } from './domain/stap.js';

// Waar ligt het werk (R-083, ADR-0053) tegen de echte database, met de app-rol: uit welke rijen de stap en het aantal dagen volgen. De beheerrol
// zet de rijen klaar zoals de use cases ze schrijven. De routes en de rollen staan in stappen.controller.test.ts. Synthetische gegevens.
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-${run}`;
const PEILDATUM = kalenderdatum('2027-03-31');

const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const vlietdorp: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const heuvelstad: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const tara = { id: id('TL'), gemeente: vlietdorp, rollen: ['teamleider'] };

let databases: GemeenteDatabases;
let vd: Kysely<Schema>;
let bekijken: StappenBekijken;

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  const { host, poort } = configuratie;
  const { gebruiker, wachtwoord } = beheer;
  vd = maakPostgresDatabase({ host, poort, database: verbinding.database, gebruiker, wachtwoord }, vlietdorp);
  await vd
    .insertInto('team')
    .values(['noord', 'zuid'].map((t) => ({ id: id(t), naam: `Team ${t}` })))
    .execute();
  await vd
    .insertInto('teamlid')
    .values({ team: id('noord'), medewerker: tara.id, rol: 'teamleider' })
    .execute();
  await sql`insert into herkomst (id, soort) values (${id('H')}, 'brp')`.execute(vd);
  await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst)
    values (${id('P')}, 'Kees', 'Synthetisch', '1950-01-01', ${id('H')})`.execute(vd);
  bekijken = new StappenBekijken(
    new TeamOpslag(databases),
    new StappenOpslag(databases, new MeldingOpslag(databases)),
    new Audittrail(databases),
    () => PEILDATUM,
  );
});

afterAll(async () => {
  await vd?.destroy();
  await databases?.onModuleDestroy();
});

/** De stap en de dagen van deze melding, gevraagd zoals het scherm dat doet; null als ze in geen stap ligt. */
async function ligt(melding: string): Promise<[string, number] | null> {
  const { zaaknummer } = await vd
    .selectFrom('melding')
    .select('zaaknummer')
    .where('id', '=', melding)
    .executeTakeFirstOrThrow();
  const gevonden: [string, number][] = [];
  for (const stap of STAPPEN) {
    for (const zaak of (await bekijken.zaken(tara, id('noord'), stap)).zaken) {
      if (zaak.zaaknummer === zaaknummer) gevonden.push([stap, zaak.dagen]);
    }
  }
  expect(gevonden.length).toBeLessThanOrEqual(1);
  return gevonden[0] ?? null;
}

const maakMelding = async (naam: string) => {
  await vd
    .insertInto('melding')
    .values({ id: id(naam), meldingsdatum: '2027-02-01', team: id('noord'), toegewezen_aan: null })
    .execute();
  return id(naam);
};

async function wijsToe(melding: string, consulent: string | null, tijdstip: string) {
  await vd
    .insertInto('toewijzing')
    .values({
      melding,
      consulent,
      tijdstip,
      ...(consulent === null
        ? { soort: 'ander team', van_team: id('zuid'), naar_team: id('noord') }
        : { soort: 'herverdelen' }),
      verdeelregel: null,
      verdeelregel_versie: null,
      geen_consulent_reden: null,
      reden: 'te hoge belasting',
      toelichting: null,
      actor: tara.id,
    })
    .execute();
  await vd.updateTable('melding').set({ toegewezen_aan: consulent }).where('id', '=', melding).execute();
}

async function verstrek(melding: string, versie: number, tijdstip: string) {
  const verslag = `V-${melding}`;
  if (versie === 1) await vd.insertInto('verslag').values({ id: verslag, melding }).execute();
  await sql`insert into verslagversie (verslag, versie, verstrekt_op, verstrekt_door, verstrekt_aan)
    values (${verslag}, ${versie}, ${tijdstip}, 'C-15', ${id('P')})`.execute(vd);
}

async function taak(melding: string, soort: 'overdracht' | 'retourbericht', tijdstip: string, bericht?: string) {
  const { id: taakId } = await vd
    .insertInto('taak')
    .values({
      melding,
      soort,
      persoon: null,
      kandidaat: null,
      correctieverzoek: null,
      aangemaakt: new Date(tijdstip),
      ...(bericht === undefined ? {} : { uitgaand_bericht: bericht, aanleiding: 'afgekeurd' }),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return () =>
    vd
      .insertInto('taakafhandeling')
      .values({ taak: taakId, afgehandeld_door: 'C-15', tijdstip: '2027-03-29T09:00:00Z' })
      .execute();
}

async function vraagAan(melding: string) {
  const aanvraag = `A-${melding}`;
  await vd
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'hulp-bij-het-huishouden',
      aanvraagdatum: '2027-03-10',
      weg: 'portaal',
      ontvangen_op: '2027-03-10T09:15:00Z',
    })
    .execute();
  return aanvraag;
}

async function biedAan(aanvraag: string, volgnummer: number, tijdstip: string, verslagversie: number) {
  await vd
    .insertInto('conceptbeschikking')
    .values({
      aanvraag,
      volgnummer,
      motivering: 'Synthetische motivering.',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang_volume: 3,
      omvang_eenheid: 'uur',
      omvang_frequentie: 'per week',
      opgeslagen_door: 'C-15',
      opgeslagen_op: tijdstip,
    })
    .execute();
  // Zonder toets, ondertekening en aanbieder: dan hangt de geldigheid alleen van het verslag af (R-028 van wmo-aanvraag).
  await vd
    .insertInto('aanbieding')
    .values({ aanvraag, volgnummer, verslagversie, aangeboden_door: 'C-15', aangeboden_op: tijdstip })
    .execute();
}

const toets = (aanvraag: string, volgnummer: number, uitkomst: string, tijdstip: string) =>
  vd
    .insertInto('toets')
    .values({
      aanvraag,
      volgnummer,
      uitkomst,
      reden: uitkomst === 'teruggestuurd' ? 'synthetische reden' : null,
      getoetst_door: 'T-1',
      getoetst_op: tijdstip,
    })
    .execute();

const stelVast = (aanvraag: string, volgnummer: number, kanaal: 'portaal' | 'post') =>
  vd
    .insertInto('beschikking')
    .values({
      aanvraag,
      volgnummer,
      inhoud: JSON.stringify({ tekst: 'synthetisch' }),
      sjabloonversie: '1',
      toets: 'altijd',
      kanaal,
      dagtekening: '2027-03-22',
      vastgesteld_op: '2027-03-22T10:00:00Z',
      bekendgemaakt_op: kanaal === 'post' ? null : '2027-03-22T10:00:00Z',
      vastgesteld_door: 'B-1',
    })
    .execute();

describe('van binnenkomst tot vaststellen (GC-292 en GC-293)', () => {
  it('volgt de rijen in de database', async () => {
    const melding = await maakMelding('M-1');
    expect(await ligt(melding)).toEqual(['toewijzen', 58]);
    await wijsToe(melding, 'C-15', '2027-02-03T09:00:00Z');
    expect(await ligt(melding)).toEqual(['onderzoek', 56]);

    // Een andere consulent, en naar een ander team en terug: daarna loopt het onderzoek door vanaf de eerste consulent.
    await wijsToe(melding, 'C-20', '2027-02-10T09:00:00Z');
    const klaar = await taak(melding, 'overdracht', '2027-02-10T09:00:00Z');
    expect(await ligt(melding)).toEqual(['onderzoek', 56]);
    await wijsToe(melding, null, '2027-02-20T09:00:00Z');
    await wijsToe(melding, null, '2027-02-21T09:00:00Z');
    expect(await ligt(melding)).toEqual(['toewijzen', 39]);
    await wijsToe(melding, 'C-15', '2027-02-22T09:00:00Z');
    expect(await ligt(melding)).toEqual(['onderzoek', 56]);

    await verstrek(melding, 1, '2027-03-01T09:00:00Z');
    expect(await ligt(melding)).toEqual(['taak', 49]);
    await klaar();
    expect(await ligt(melding)).toEqual(['aanvraag', 30]);
    await verstrek(melding, 2, '2027-03-05T09:00:00Z');
    expect(await ligt(melding)).toEqual(['aanvraag', 26]);

    const aanvraag = await vraagAan(melding);
    expect(await ligt(melding)).toEqual(['voorbereiden', 21]);
    await biedAan(aanvraag, 1, '2027-03-15T09:00:00Z', 2);
    expect(await ligt(melding)).toEqual(['toetsen', 16]);
    await toets(aanvraag, 1, 'teruggestuurd', '2027-03-17T09:00:00Z');
    expect(await ligt(melding)).toEqual(['voorbereiden', 14]);
    await biedAan(aanvraag, 2, '2027-03-18T09:00:00Z', 2);
    await toets(aanvraag, 2, 'goedgekeurd', '2027-03-20T09:00:00Z');
    expect(await ligt(melding)).toEqual(['vaststellen', 11]);

    // Een nieuwe versie van het verslag: de aanbieding vervalt, en de laatste toets is het laatste wat bekend is.
    await verstrek(melding, 3, '2027-03-21T09:00:00Z');
    expect(await ligt(melding)).toEqual(['voorbereiden', 11]);
  });
});

describe('na het vaststellen (GC-294)', () => {
  it('de brief moet nog weg, en daarna ligt de zaak nergens meer', async () => {
    const melding = await maakMelding('M-2');
    await wijsToe(melding, 'C-15', '2027-02-03T09:00:00Z');
    const aanvraag = await vraagAan(melding);
    await biedAan(aanvraag, 1, '2027-03-15T09:00:00Z', 0);
    await stelVast(aanvraag, 1, 'post');
    expect(await ligt(melding)).toEqual(['versturen', 9]);
    await vd
      .insertInto('beschikking_verzending')
      .values({ aanvraag, verzonden_op: '2027-03-23', actor: 'C-15', tijdstip: '2027-03-23T09:00:00Z' })
      .execute();
    await vd.updateTable('melding').set({ status: 'afgerond' }).where('id', '=', melding).execute();
    expect(await ligt(melding)).toBeNull();
  });

  it('wacht op de aanbieder, een taak na een afkeur, opnieuw versturen, en een goedkeuring', async () => {
    const melding = await maakMelding('M-3');
    await wijsToe(melding, 'C-15', '2027-02-03T09:00:00Z');
    const aanvraag = await vraagAan(melding);
    await biedAan(aanvraag, 1, '2027-03-15T09:00:00Z', 0);
    await stelVast(aanvraag, 1, 'portaal');
    await vd.updateTable('melding').set({ status: 'afgerond' }).where('id', '=', melding).execute();
    const nummer = async (reeks: string) =>
      Number((await sql<{ n: string }>`select nextval(${reeks}) as n`.execute(vd)).rows[0]?.n);
    const { id: toewijzing } = await vd
      .insertInto('toewijzing_aanbieder')
      .values({
        aanvraag,
        melding,
        toewijzingsnummer: await nummer('toewijzingsnummer_reeks'),
        aanbieder: 'aanbieder-vlietdorp',
        categorie: '01',
        code: 'VH01',
        toegewezen_op: '2027-03-24T10:00:00Z',
        ingangsdatum: '2027-04-01',
        einddatum: '2027-09-30',
        omvang_volume: 3,
        omvang_eenheid: 'uur',
        omvang_frequentie: 'per week',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(await ligt(melding)).toBeNull();

    const verstuur = async (aanleiding: string, tijdstip: string) => {
      const { id: bericht } = await vd
        .insertInto('uitgaand_bericht')
        .values({
          toewijzing,
          soort: 'WMO301',
          identificatie: String(await nummer('berichtidentificatie_reeks')),
          dagtekening: tijdstip.slice(0, 10),
          aanleiding,
          inhoud: '<synthetisch/>',
          gemaakt_op: tijdstip,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      // Aangenomen door de keten: een draaiende verzender pakt dit bericht dan niet meer op (LES-0011).
      await vd
        .insertInto('verzendpoging')
        .values({ bericht, volgnummer: 1, tijdstip, uitkomst: 'aangenomen' })
        .execute();
      return bericht;
    };
    const antwoord = (bericht: string, uitkomst: string, tijdstip: string) =>
      vd
        .insertInto('retourbericht')
        .values({
          bericht,
          uitkomst,
          retourcodes: uitkomst === 'goedgekeurd' ? [] : ['0001'],
          identificatie_retour: randomUUID().slice(0, 12),
          dagtekening_retour: tijdstip.slice(0, 10),
          ontvangen_op: tijdstip,
        })
        .execute();

    const eerste = await verstuur('bekendmaking', '2027-03-24T10:00:00Z');
    expect(await ligt(melding)).toEqual(['antwoord', 7]);
    await antwoord(eerste, 'afgekeurd', '2027-03-26T09:00:00Z');
    const klaar = await taak(melding, 'retourbericht', '2027-03-26T09:00:00Z', eerste);
    expect(await ligt(melding)).toEqual(['taak', 5]);
    await klaar();
    expect(await ligt(melding)).toBeNull();
    const tweede = await verstuur('opnieuw versturen', '2027-03-29T09:00:00Z');
    expect(await ligt(melding)).toEqual(['antwoord', 2]);
    await antwoord(tweede, 'goedgekeurd', '2027-03-30T09:00:00Z');
    expect(await ligt(melding)).toBeNull();
  });
});

describe('wat klaar is, voor de terugblik (R-086)', () => {
  it('leest het verloop van elk besluit dat bekend is, en wanneer de aanbieder goedkeurde', async () => {
    const melding = await maakMelding('M-4');
    await wijsToe(melding, 'C-15', '2027-02-03T09:00:00Z');
    await wijsToe(melding, null, '2027-02-10T09:00:00Z');
    // 23.30 uur UTC is in Nederland al de volgende dag.
    await wijsToe(melding, 'C-15', '2027-02-14T23:30:00Z');
    await verstrek(melding, 1, '2027-03-01T09:00:00Z');
    const aanvraag = await vraagAan(melding);
    await biedAan(aanvraag, 1, '2027-03-15T09:00:00Z', 1);
    await toets(aanvraag, 1, 'teruggestuurd', '2027-03-17T09:00:00Z');
    await biedAan(aanvraag, 2, '2027-03-18T09:00:00Z', 1);
    await toets(aanvraag, 2, 'goedgekeurd', '2027-03-20T09:00:00Z');
    await stelVast(aanvraag, 2, 'post');

    const opslag = new StappenOpslag(databases, new MeldingOpslag(databases));
    const sinds = async (vanaf: string) => {
      const { besluiten, antwoorden } = await opslag.afgerond(vlietdorp, [id('noord')], kalenderdatum(vanaf));
      const opDag = [...besluiten].sort((a, b) => a.bekendOp.localeCompare(b.bekendOp));
      return { besluiten: opDag.map((b) => [b.bekendOp, b.wissels.length]), antwoorden };
    };
    // Vastgesteld is nog niet bekend: de brief moet nog weg. M-3 ging digitaal, M-2 per post.
    const antwoorden = [{ team: id('noord'), bekendOp: '2027-03-22', goedgekeurdOp: '2027-03-30' }];
    expect(await sinds('2027-01-01')).toEqual({
      besluiten: [
        ['2027-03-22', 1],
        ['2027-03-23', 1],
      ],
      antwoorden,
    });
    await vd
      .insertInto('beschikking_verzending')
      .values({ aanvraag, verzonden_op: '2027-03-24', actor: 'C-15', tijdstip: '2027-03-25T09:00:00Z' })
      .execute();
    expect(await sinds('2027-03-24')).toEqual({ besluiten: [['2027-03-24', 3]], antwoorden });

    const { besluiten } = await opslag.afgerond(vlietdorp, [id('noord')], kalenderdatum('2027-03-24'));
    expect(besluiten).toEqual([
      {
        team: id('noord'),
        ontvangenOp: '2027-02-01',
        wissels: [
          { op: '2027-02-03', metConsulent: true },
          { op: '2027-02-10', metConsulent: false },
          { op: '2027-02-15', metConsulent: true },
        ],
        verslagen: ['2027-03-01'],
        aanvraagOp: '2027-03-10',
        stukken: null,
        aanbiedingen: [
          { op: '2027-03-15', toetsen: true, toets: { op: '2027-03-17', goedgekeurd: false } },
          { op: '2027-03-18', toetsen: true, toets: { op: '2027-03-20', goedgekeurd: true } },
        ],
        vastgesteldOp: '2027-03-22',
        bekendOp: '2027-03-24',
      },
    ]);
    expect(await opslag.afgerond(vlietdorp, [id('zuid')], kalenderdatum('2027-01-01'))).toEqual({
      besluiten: [],
      antwoorden: [],
    });
    expect((await opslag.afgerond(heuvelstad, [id('noord')], kalenderdatum('2027-01-01'))).besluiten).toEqual([]);
  });
});

describe('de grens van team en gemeente, en de audit', () => {
  it('telt per eigen team, met één auditregel op het team in de eigen gemeente', async () => {
    await vd
      .insertInto('melding')
      .values({ id: id('M-9'), meldingsdatum: '2027-01-04', team: id('zuid'), toegewezen_aan: null })
      .execute();
    const { teams } = await bekijken.overzicht(tara);
    expect(teams.map((t) => t.id)).toEqual([id('noord')]);
    expect(teams[0]?.stappen.find((s) => s.stap === 'toewijzen')).toMatchObject({ aantal: 0, langstWachtend: null });

    const regels = await databases
      .voor(vlietdorp)
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id', 'doel', 'gemeente'])
      .where('actor', '=', tara.id)
      .where('objecttype', '=', 'team')
      .execute();
    expect(regels).toEqual([
      {
        handeling: 'stappen raadplegen',
        objecttype: 'team',
        object_id: id('noord'),
        doel: 'termijnen bewaken',
        gemeente: 'vlietdorp',
      },
    ]);
    // Hetzelfde interne ID in Heuvelstad is daar van geen team de teamleider.
    expect((await bekijken.overzicht({ ...tara, gemeente: heuvelstad })).teams).toEqual([]);
  });
});
