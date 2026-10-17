import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Audittrail } from '../audit/audittrail.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { MeldingOpslag } from '../wmo-melding/adapters/database/melding-opslag.js';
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

    await opslag.opslaan(vlietdorp, { id, meldingsdatum: '2026-11-02', toegewezenAan: 'consulent-fatima' });

    expect(await opslag.haal(vlietdorp, id)).toEqual({
      id,
      meldingsdatum: '2026-11-02',
      toegewezenAan: 'consulent-fatima',
      status: 'nieuw',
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

describe('audittrail is append-only (afgedwongen door de database)', () => {
  it('de app-rol kan een auditregel schrijven en lezen', async () => {
    const objectId = `M-test-${randomUUID()}`;

    await new Audittrail(databases).schrijf(vlietdorp, {
      actor: 'consulent-fatima',
      handeling: 'raadplegen',
      objecttype: 'melding',
      objectId,
      doel: 'integratietest',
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
      handeling: 'raadplegen',
      doel: 'integratietest',
    });
  });

  it.each([
    ['UPDATE op audit', sql`update audit set doel = 'gewijzigd'`],
    ['DELETE op audit', sql`delete from audit`],
    ['TRUNCATE op audit', sql`truncate audit`],
    ['DELETE op melding', sql`delete from melding`],
    ['een tabel aanmaken', sql`create table indringer (id int)`],
  ])('de app-rol mag geen %s', async (_omschrijving, opdracht) => {
    await expect(opdracht.execute(databases.voor(vlietdorp))).rejects.toThrow(/permission denied/);
  });

  it('de app-rol mag geen tabel verwijderen', async () => {
    await expect(sql`drop table audit`.execute(databases.voor(vlietdorp))).rejects.toThrow(/must be owner/);
  });
});
