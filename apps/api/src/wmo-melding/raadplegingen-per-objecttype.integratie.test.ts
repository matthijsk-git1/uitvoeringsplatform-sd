import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { type GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import type { Auditspoor } from '../raadplegingen/domain/raadpleging.js';
import { IN_DE_LIJST, NIET_IN_DE_LIJST, RaadplegingenOpslag } from './adapters/database/raadplegingen-opslag.js';

// Elk objecttype uit IN_DE_LIJST leidt de query echt af naar de persoon (R-024; ADR-0036; #466). `archief/adapters/database/raadplegingen-van-de-wmo.test.ts` eist dat elk objecttype in een
// van de twee lijsten staat; deze dat de lijst klopt met de query, tegen de echte database en gelezen met de app-rol. Alles in één transactie die wordt
// teruggedraaid: er blijft geen zaak, geen bericht in de wachtrij en geen auditregel achter (LES-0011). Alle gegevens synthetisch.
const configuratie = leesConfiguratie(process.env);
const vlietdorp: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);
const OP = '2027-02-15T10:00:00.000Z';
const ACTOR = `C-15-${randomUUID().slice(0, 8)}`;
type Objecten = Record<(typeof IN_DE_LIJST)[number], string>;

let vd: Kysely<Schema>;

beforeAll(() => {
  const beheer = leesBeheerConfiguratie(process.env);
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === vlietdorp);
  if (!verbinding) throw new Error('Geen verbinding voor vlietdorp');
  vd = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp,
  );
});
afterAll(async () => {
  await vd?.destroy();
});

async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  const terug = new Error('terugdraaien');
  await vd
    .transaction()
    .execute(async (trx) => {
      await werk(trx);
      throw terug;
    })
    .catch((fout: unknown) => {
      if (fout !== terug) throw fout;
    });
}

/** Een persoon zonder BSN, met een eigen zaak waar van elk objecttype één object bij hoort. */
async function maakObjecten(trx: Transaction<Schema>): Promise<{ melding: string; objecten: Objecten }> {
  const id = randomUUID;
  const herkomst = (
    await trx.insertInto('herkomst').values({ soort: 'invoer' }).returning('id').executeTakeFirstOrThrow()
  ).id;
  const leeg = { voornamen: null, achternaam: null, geboortedatum: null, straat: null, huisnummer: null };
  const persoon = (
    await trx
      .insertInto('persoon')
      .values({ ...leeg, bsn: null, bsn_herkomst: null, postcode: null, woonplaats: null, gegevens_herkomst: herkomst })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  const [melding, verslag, aanvraag, document, correctieverzoek, bericht, contactmoment] = [
    id(),
    id(),
    id(),
    id(),
    id(),
    id(),
    id(),
  ];
  await trx
    .insertInto('melding')
    .values({
      id: melding,
      meldingsdatum: '2027-01-11',
      toegewezen_aan: ACTOR,
      status: 'in behandeling',
      team: 'standaard',
    })
    .execute();
  await trx
    .insertInto('betrokkenheid')
    .values({ melding, persoon, rol: 'cliënt', koppelgrond: 'zonder BSN', koppelherkomst: herkomst })
    .execute();
  await trx.insertInto('verslag').values({ id: verslag, melding }).execute();
  await trx
    .insertInto('verslagversie')
    .values({ verslag, versie: 1, verstrekt_op: OP, verstrekt_aan: persoon, verstrekt_door: ACTOR })
    .execute();
  await trx
    .insertInto('correctieverzoek')
    .values({ id: correctieverzoek, verslag, versie: 1, persoon, tekst: 'Synthetisch verzoek.', ingediend_op: OP })
    .execute();
  await trx
    .insertInto('document')
    .values({
      id: document,
      melding,
      soort: 'offerte',
      herkomst: 'externe partij',
      onderwerp: 'Synthetisch onderwerp',
      mediatype: 'application/pdf',
      grootte: 10,
      sha256: 'a'.repeat(64),
      objectsleutel: `synthetisch/${document}`,
      objectversie: '1',
      toegevoegd_door: ACTOR,
      toegevoegd_op: OP,
    })
    .execute();
  const taak = (
    await trx.insertInto('taak').values({ soort: 'overdracht', melding }).returning('id').executeTakeFirstOrThrow()
  ).id;
  await trx
    .insertInto('bericht')
    .values({
      id: bericht,
      persoon,
      melding: null,
      soort: 'voorkeur opnieuw instellen',
      inhoud: JSON.stringify({ tekst: 'Synthetisch' }),
      toegankelijk_op: OP,
    })
    .execute();
  await trx
    .insertInto('contactmoment')
    .values({
      id: contactmoment,
      kanaal: 'telefoon',
      onderwerp: 'algemene voorziening',
      tijdstip: OP,
      persoon,
      vastgelegd_door: ACTOR,
    })
    .execute();
  await trx
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'begeleiding',
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00.000Z',
      geregistreerd_op: null,
      geregistreerd_door: null,
    })
    .execute();
  await trx
    .insertInto('conceptbeschikking')
    .values({ aanvraag, volgnummer: 1, opgeslagen_door: ACTOR, opgeslagen_op: OP })
    .execute();
  await trx
    .insertInto('aanbieding')
    .values({ aanvraag, volgnummer: 1, aangeboden_door: ACTOR, aangeboden_op: OP })
    .execute();
  await trx
    .insertInto('beschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      inhoud: JSON.stringify({ synthetisch: true }),
      sjabloonversie: 'test',
      toets: 'nooit',
      dagtekening: '2027-02-15',
      bekendgemaakt_op: OP,
      vastgesteld_door: ACTOR,
    })
    .execute();
  const volgend = async (reeks: string) =>
    Number((await sql<{ n: string }>`select nextval(${reeks}) as n`.execute(trx)).rows[0]?.n);
  const toewijzing = (
    await trx
      .insertInto('toewijzing_aanbieder')
      .values({
        aanvraag,
        melding,
        toewijzingsnummer: await volgend('toewijzingsnummer_reeks'),
        aanbieder: 'aanbieder-vlietdorp',
        categorie: '01',
        code: 'VH01',
        toegewezen_op: OP,
        ingangsdatum: '2027-03-01',
        einddatum: '2027-08-31',
        omvang_volume: 3,
        omvang_eenheid: 'uur',
        omvang_frequentie: 'per week',
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  const uitgaand = (
    await trx
      .insertInto('uitgaand_bericht')
      .values({
        toewijzing,
        soort: 'WMO301',
        identificatie: String(await volgend('berichtidentificatie_reeks')),
        dagtekening: '2027-02-15',
        aanleiding: 'bekendmaking',
        inhoud: '<synthetisch/>',
        gemaakt_op: OP,
      })
      .returning('id')
      .executeTakeFirstOrThrow()
  ).id;
  return {
    melding,
    objecten: {
      persoon,
      kennisgeving: persoon,
      melding,
      verslag,
      document,
      taak,
      aanvraag,
      beschikking: aanvraag,
      toewijzing,
      'uitgaand bericht': uitgaand,
      correctieverzoek,
      bericht,
      contactmoment,
    },
  };
}

const schrijf = (trx: Transaction<Schema>, objecttype: string, objectId: string) =>
  trx
    .insertInto('audit')
    .values({
      gemeente: vlietdorp,
      actor: ACTOR,
      actortype: 'medewerker',
      handeling: 'raadplegen',
      objecttype,
      object_id: objectId,
      doel: 'onderzoek',
    })
    .execute();

/** Wat de echte adapter over deze persoon vindt, binnen de transactie en met de rechten van de app-rol. */
async function sporenVan(trx: Transaction<Schema>, persoon: string): Promise<Auditspoor[]> {
  const inDezeTransactie = {
    voor: () => ({ transaction: () => ({ execute: (werk: (t: typeof trx) => unknown) => werk(trx) }) }),
  } as unknown as GemeenteDatabases;
  await sql`set local role app_vlietdorp`.execute(trx);
  const sporen = await new RaadplegingenOpslag(inDezeTransactie).binnen(vlietdorp, (o) => o.sporenVan(persoon));
  await sql`reset role`.execute(trx);
  return sporen;
}

it('van elk objecttype uit de lijst vindt de inwoner de regel over zichzelf, en een ander niet', async () => {
  await inTransactie(async (trx) => {
    const eigen = await maakObjecten(trx);
    const ander = await maakObjecten(trx);
    for (const objecttype of IN_DE_LIJST) await schrijf(trx, objecttype, eigen.objecten[objecttype]);

    const sporen = await sporenVan(trx, eigen.objecten.persoon);

    expect(sporen.map((s) => s.objecttype)).toEqual([...IN_DE_LIJST]);
    // Alleen wat niet bij een zaak hoort, noemt geen melding.
    expect(sporen.filter((s) => s.melding === null).map((s) => s.objecttype)).toEqual([
      'persoon',
      'kennisgeving',
      'bericht',
      'contactmoment',
    ]);
    expect(sporen.every((s) => s.melding === null || s.melding.id === eigen.melding)).toBe(true);
    expect(await sporenVan(trx, ander.objecten.persoon)).toEqual([]);
  });
});

it('wat bewust niet in de lijst komt, komt er niet in, ook niet als het object de persoon is', async () => {
  await inTransactie(async (trx) => {
    const { objecten } = await maakObjecten(trx);
    for (const objecttype of Object.keys(NIET_IN_DE_LIJST)) await schrijf(trx, objecttype, objecten.persoon);

    expect(await sporenVan(trx, objecten.persoon)).toEqual([]);
  });
});
