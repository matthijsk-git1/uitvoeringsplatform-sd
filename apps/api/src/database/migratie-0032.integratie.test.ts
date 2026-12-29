import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { EENHEDEN, FREQUENTIES } from '../berichtenverkeer/domain/toewijzingsbericht.js';
import { maakJeugdLeeg } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0032 from './migraties/0032-toewijzing-en-uitgaande-wachtrij.js';
import * as m0034 from './migraties/0034-taak-retourbericht.js';
import * as m0049 from './migraties/0049-jeugdbesluit.js';
import * as m0050 from './migraties/0050-jeugdkennisgeving.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0058 from './migraties/0058-jeugdbesluit-per-post.js';
import * as m0059 from './migraties/0059-beschikking-per-post.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import * as m0073 from './migraties/0073-jeugdbesluit-terugsturen.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0118 from './migraties/0118-aanbieding-op-aanbod.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0032 (R-031, R-032, R-033; ADR-0038, optie 2A, 3A en 4A): de toewijzing aan de aanbieder, de uitgaande
// wachtrij en het retourbericht. Wat de database zelf afdwingt (de sleutels van K4), wat elke rol mag, en dat up
// herhaalbaar is (LES-0014). Als beheerrol in één transactie die altijd teruggaat (LES-0011). Synthetische ID's.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);
const run = randomUUID().slice(0, 8);
const id = (naam: string) => `${naam}-0032-${run}`;

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
});

afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** Probeert een stap en zet de transactie daarna terug naar vóór die stap; geeft de fout, of undefined. */
async function probeer(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<unknown> {
  await sql`savepoint probeer`.execute(trx);
  const fout = await stap().then(
    () => undefined,
    (f: unknown) => f,
  );
  await sql`rollback to savepoint probeer`.execute(trx);
  return fout;
}

/** Per tabel welke rechten de rol heeft, als `S`, `I`, `U`, `D` en `T`. */
async function rechten(trx: Transaction<Schema>, rol: string, tabellen: readonly string[]) {
  const { rows } = await sql<{ tabel: string; rechten: string }>`
    select t as tabel, string_agg(left(p, 1), '' order by o) filter (where has_table_privilege(${rol}, t, p)) as rechten
    from unnest(${tabellen}::text[]) t,
      unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)
    group by t`.execute(trx);
  return Object.fromEntries(rows.map((r) => [r.tabel, r.rechten ?? '']));
}

/** De kolommen van een tabel die de rol mag lezen. */
async function leesbaar(trx: Transaction<Schema>, rol: string, tabel: string): Promise<string[]> {
  const { rows } = await sql<{ kolom: string }>`
    select column_name as kolom from information_schema.columns
    where table_schema = current_schema() and table_name = ${tabel}
      and has_column_privilege(${rol}, ${tabel}, column_name, 'SELECT')
    order by ordinal_position`.execute(trx);
  return rows.map((r) => r.kolom);
}

const CONFIGURATIE = ['aanbieder', 'voorziening_product'] as const;
const GROEIT = ['toewijzing_aanbieder', 'uitgaand_bericht', 'verzendpoging', 'retourbericht'] as const;
const ALLE = [...CONFIGURATIE, ...GROEIT];
/** Wat de verzender nooit mag lezen of schrijven (ADR-0038, optie 3A). */
const BUITEN_BEREIK = [
  'persoon',
  'melding',
  'verslag',
  'aanvraag',
  'conceptbeschikking',
  'beschikking',
  'bericht',
  'taak',
  'taakafhandeling',
];

/** Een bekendgemaakte beschikking (GC-158: bekendgemaakt op 2027-02-15 om 11:00 Nederlandse tijd); geeft aanvraag en melding. */
async function beschikking(trx: Transaction<Schema>, naam: string): Promise<{ aanvraag: string; melding: string }> {
  const team = await trx.selectFrom('team').select('id').executeTakeFirstOrThrow();
  const melding = id(`M-${naam}`);
  const aanvraag = id(naam);
  await trx
    .insertInto('melding')
    .values({ id: melding, meldingsdatum: '2027-01-11', team: team.id, toegewezen_aan: null })
    .execute();
  await trx
    .insertInto('aanvraag')
    .values({
      id: aanvraag,
      melding,
      voorziening: 'hulp-bij-het-huishouden',
      aanvraagdatum: '2027-02-08',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
    })
    .execute();
  await trx
    .insertInto('conceptbeschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      motivering: 'Synthetische motivering.',
      ingangsdatum: '2027-03-01',
      einddatum: '2027-08-31',
      omvang_volume: 3,
      omvang_eenheid: 'uur',
      omvang_frequentie: 'per week',
      opgeslagen_door: 'C-15',
      opgeslagen_op: '2027-02-09T09:00:00Z',
    })
    .execute();
  await trx
    .insertInto('aanbieding')
    .values({ aanvraag, volgnummer: 1, aangeboden_door: 'C-15', aangeboden_op: '2027-02-09T10:00:00Z' })
    .execute();
  await trx
    .insertInto('beschikking')
    .values({
      aanvraag,
      volgnummer: 1,
      inhoud: JSON.stringify({ tekst: 'synthetisch' }),
      sjabloonversie: '1',
      toets: 'altijd',
      dagtekening: '2027-02-15',
      bekendgemaakt_op: '2027-02-15T10:00:00Z',
      vastgesteld_door: 'B-1',
    })
    .execute();
  return { aanvraag, melding };
}

const TOEWIJZING = {
  aanbieder: 'aanbieder-vlietdorp',
  categorie: '01',
  code: 'VH01',
  toegewezen_op: '2027-02-15T10:00:00Z',
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang_volume: 3,
  omvang_eenheid: 'uur',
  omvang_frequentie: 'per week',
} as const;

async function nummer(trx: Transaction<Schema>): Promise<number> {
  const { rows } = await sql<{ n: string }>`select nextval('toewijzingsnummer_reeks') as n`.execute(trx);
  return Number(rows[0]?.n);
}

/** Een toewijzing bij een verse beschikking; geeft haar ID. */
async function toewijzing(trx: Transaction<Schema>, naam: string): Promise<string> {
  const b = await beschikking(trx, naam);
  const rij = await trx
    .insertInto('toewijzing_aanbieder')
    .values({ ...b, ...TOEWIJZING, toewijzingsnummer: await nummer(trx) })
    .returning('id')
    .executeTakeFirstOrThrow();
  return rij.id;
}

const BERICHT = {
  soort: 'WMO301',
  dagtekening: '2027-02-15',
  aanleiding: 'bekendmaking',
  inhoud: '<Bericht>synthetisch</Bericht>',
  gemaakt_op: '2027-02-15T10:00:00Z',
} as const;

async function bericht(
  trx: Transaction<Schema>,
  toewijzingId: string,
  identificatie: string,
  anders: object = {},
): Promise<string> {
  const rij = await trx
    .insertInto('uitgaand_bericht')
    .values({ ...BERICHT, toewijzing: toewijzingId, identificatie, ...anders })
    .returning('id')
    .executeTakeFirstOrThrow();
  return rij.id;
}

describe('migratie 0032: de toewijzing aan de aanbieder en de uitgaande wachtrij', () => {
  it('de app-rol leest de configuratie en voegt een toewijzing en een bericht toe; de kennisgever niets, het beheer alleen de inrichting', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'app_vlietdorp', ALLE)).toEqual({
        aanbieder: 'S',
        voorziening_product: 'S',
        toewijzing_aanbieder: 'SI',
        // Alleen INSERT op de hele tabel; lezen per kolom, zie de volgende test.
        uitgaand_bericht: 'I',
        verzendpoging: 'S',
        retourbericht: 'S',
      });
      const niets = Object.fromEntries(ALLE.map((t) => [t, '']));
      expect(await rechten(trx, 'kennisgever_vlietdorp', ALLE)).toEqual(niets);
      // Sinds migratie 0078 (AUD-014).
      expect(await rechten(trx, 'teambeheer_vlietdorp', ALLE)).toEqual({
        ...niets,
        aanbieder: 'S',
        voorziening_product: 'S',
      });
    });
  });

  it('de app-rol leest van een bericht alles behalve de XML; alleen de verzender leest haar (optie 3A)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await leesbaar(trx, 'app_vlietdorp', 'uitgaand_bericht')).toEqual([
        'id',
        'toewijzing',
        'soort',
        'identificatie',
        'dagtekening',
        'aanleiding',
        'gemaakt_op',
      ]);
      expect(await leesbaar(trx, 'ketenverzender_vlietdorp', 'uitgaand_bericht')).toContain('inhoud');
      expect(await leesbaar(trx, 'kennisgever_vlietdorp', 'uitgaand_bericht')).toEqual([]);
    });
  });

  it('de verzender leest de wachtrij en voegt een poging, een retourbericht en een auditregel toe; verder niets (optie 4A)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'ketenverzender_vlietdorp', [...ALLE, 'audit', ...BUITEN_BEREIK])).toEqual({
        aanbieder: 'S',
        voorziening_product: '',
        toewijzing_aanbieder: 'S',
        uitgaand_bericht: 'S',
        verzendpoging: 'SI',
        retourbericht: 'SI',
        audit: 'I',
        ...Object.fromEntries(BUITEN_BEREIK.map((t) => [t, ''])),
        // Sinds migratie 0034 voegt de verzender de taak `retourbericht` toe (R-032).
        taak: 'I',
      });
      // Ook geen enkele kolom van wat buiten bereik is; van een taak alleen of ze er is, waarom, en of ze is afgehandeld
      // (migratie 0034 en 0064).
      for (const tabel of BUITEN_BEREIK) {
        expect(await leesbaar(trx, 'ketenverzender_vlietdorp', tabel)).toEqual(
          { taak: ['id', 'soort', 'uitgaand_bericht', 'aanleiding'], taakafhandeling: ['taak'] }[tabel] ?? [],
        );
      }
      // De verzender van de ene gemeente bestaat niet als rol met rechten in deze database voor een andere gemeente.
      expect(await rechten(trx, 'ketenverzender_heuvelstad', ALLE)).toEqual(
        Object.fromEntries(ALLE.map((t) => [t, ''])),
      );
    });
  });

  it('als de verzender: de XML lezen en een poging toevoegen lukt; een bericht wijzigen of een melding lezen niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const b = await bericht(trx, await toewijzing(trx, 'A-rol'), id('UB').slice(-12));
      await sql`set local role ketenverzender_vlietdorp`.execute(trx);
      expect((await trx.selectFrom('uitgaand_bericht').select('inhoud').where('id', '=', b).execute())[0]?.inhoud).toBe(
        BERICHT.inhoud,
      );
      await trx
        .insertInto('verzendpoging')
        .values({ bericht: b, volgnummer: 1, tijdstip: '2027-02-15T10:01:00Z', uitkomst: 'aangenomen' })
        .execute();
      expect(
        String(
          await probeer(trx, () =>
            trx.updateTable('uitgaand_bericht').set({ inhoud: 'x' }).where('id', '=', b).execute(),
          ),
        ),
      ).toMatch(/permission denied/);
      expect(String(await probeer(trx, () => trx.deleteFrom('verzendpoging').execute()))).toMatch(/permission denied/);
      expect(String(await probeer(trx, () => trx.selectFrom('melding').select('id').execute()))).toMatch(
        /permission denied/,
      );
      expect(String(await probeer(trx, () => trx.selectFrom('persoon').select('id').execute()))).toMatch(
        /permission denied/,
      );
      await sql`reset role`.execute(trx);

      await sql`set local role app_vlietdorp`.execute(trx);
      expect(String(await probeer(trx, () => trx.selectFrom('uitgaand_bericht').select('inhoud').execute()))).toMatch(
        /permission denied/,
      );
      expect(
        await trx.selectFrom('uitgaand_bericht').select('identificatie').where('id', '=', b).execute(),
      ).toHaveLength(1);
      expect(
        String(
          await probeer(trx, () =>
            trx
              .insertInto('verzendpoging')
              .values({ bericht: b, volgnummer: 2, tijdstip: '2027-02-15T10:02:00Z', uitkomst: 'transportfout' })
              .execute(),
          ),
        ),
      ).toMatch(/permission denied/);
      await sql`reset role`.execute(trx);
    });
  });

  it('Vlietdorp heeft een gemeentecode, één synthetische aanbieder en per voorziening een product (K8)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Terug tot vóór migratie 0119: één rij per voorziening, met wat er vandaag geldt.
      await m0119.down(trx);
      expect((await trx.selectFrom('gemeente_instelling').select('gemeentecode').execute())[0]?.gemeentecode).toBe(
        '0518',
      );
      expect(await trx.selectFrom('aanbieder').selectAll().where('id', '=', 'aanbieder-vlietdorp').execute()).toEqual([
        {
          id: 'aanbieder-vlietdorp',
          naam: 'Aanbieder Vlietdorp (synthetisch)',
          agb_code: '00000001',
          laatste_dag: null,
        },
      ]);
      // Alleen de voorzieningen uit de inrichting: wat het beheer in een andere test toevoegde, blijft staan (R-075).
      const ingericht = ['begeleiding', 'hulp-bij-het-huishouden'];
      const producten = trx.selectFrom('voorziening_product').selectAll().where('voorziening', 'in', ingericht);
      expect(await producten.orderBy('categorie').execute()).toEqual([
        {
          voorziening: 'hulp-bij-het-huishouden',
          aanbieder: 'aanbieder-vlietdorp',
          categorie: '01',
          code: 'VH01',
          laatste_dag: null,
        },
        {
          voorziening: 'begeleiding',
          aanbieder: 'aanbieder-vlietdorp',
          categorie: '02',
          code: 'VB01',
          laatste_dag: null,
        },
      ]);
    });
  });

  it('de configuratie: een gemeentecode van vier cijfers, een AGB-code van acht, een code van hoogstens vijf posities', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0119.down(trx);
      const fout = async (stap: () => Promise<unknown>) => String(await probeer(trx, stap));
      expect(await fout(() => sql`update gemeente_instelling set gemeentecode = '518'`.execute(trx))).toMatch(
        /gemeente_instelling_gemeentecode_geldig/,
      );
      expect(
        await fout(() =>
          trx.insertInto('aanbieder').values({ id: 'x', naam: 'X (synthetisch)', agb_code: '1234567' }).execute(),
        ),
      ).toMatch(/aanbieder_agb_code_geldig/);
      expect(
        await fout(() =>
          trx.insertInto('aanbieder').values({ id: 'x', naam: 'X (synthetisch)', agb_code: '00000001' }).execute(),
        ),
      ).toMatch(/aanbieder_agb_code_uniek/);
      expect(
        await fout(() => trx.insertInto('aanbieder').values({ id: 'x', naam: ' ', agb_code: '00000009' }).execute()),
      ).toMatch(/aanbieder_naam_gevuld/);
      expect(await fout(() => sql`update voorziening_product set code = 'TELANG'`.execute(trx))).toMatch(
        /voorziening_product_code_geldig/,
      );
      expect(await fout(() => sql`update voorziening_product set categorie = '1'`.execute(trx))).toMatch(
        /voorziening_product_categorie_geldig/,
      );
    });
  });

  it('een toewijzing: één per beschikking, een uniek nummer van hoogstens negen cijfers, alleen bij een beschikking (R-031)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const b = await beschikking(trx, 'A-1');
      const ander = await beschikking(trx, 'A-2');
      const n = await nummer(trx);
      const voegToe = (waarden: object) =>
        probeer(trx, () =>
          trx
            .insertInto('toewijzing_aanbieder')
            .values({ ...b, ...TOEWIJZING, toewijzingsnummer: n, ...waarden })
            .execute(),
        );

      expect(String(await voegToe({ aanvraag: id('bestaat-niet') }))).toMatch(/toewijzing_aanbieder_aanvraag_fkey/);
      expect(String(await voegToe({ toewijzingsnummer: 1_000_000_000 }))).toMatch(/toewijzing_aanbieder_nummer_geldig/);
      expect(String(await voegToe({ toewijzingsnummer: 0 }))).toMatch(/toewijzing_aanbieder_nummer_geldig/);
      expect(String(await voegToe({ aanbieder: 'bestaat-niet' }))).toMatch(/toewijzing_aanbieder_aanbieder_fkey/);
      expect(String(await voegToe({ einddatum: '2027-02-28' }))).toMatch(/toewijzing_aanbieder_einde_na_ingang/);
      expect(String(await voegToe({ omvang_volume: 0 }))).toMatch(/toewijzing_aanbieder_volume_geldig/);
      expect(String(await voegToe({ omvang_eenheid: 'uurtje' }))).toMatch(/toewijzing_aanbieder_eenheid_geldig/);
      expect(String(await voegToe({ omvang_frequentie: 'soms' }))).toMatch(/toewijzing_aanbieder_frequentie_geldig/);
      expect(String(await voegToe({ niet_via_berichtenverkeer: true }))).toMatch(
        /toewijzing_aanbieder_reden_bij_niet_via_berichtenverkeer/,
      );
      expect(String(await voegToe({ niet_via_berichtenverkeer: true, reden_niet_via_berichtenverkeer: '  ' }))).toMatch(
        /toewijzing_aanbieder_reden_bij_niet_via_berichtenverkeer/,
      );
      expect(String(await voegToe({ reden_niet_via_berichtenverkeer: 'synthetische reden' }))).toMatch(
        /toewijzing_aanbieder_reden_bij_niet_via_berichtenverkeer/,
      );
      expect(
        await voegToe({ niet_via_berichtenverkeer: true, reden_niet_via_berichtenverkeer: 'synthetische reden' }),
      ).toBeUndefined();

      await trx
        .insertInto('toewijzing_aanbieder')
        .values({ ...b, ...TOEWIJZING, toewijzingsnummer: n })
        .execute();
      // Een tweede toewijzing bij dezelfde beschikking, en hetzelfde nummer bij een andere.
      expect(String(await voegToe({ toewijzingsnummer: await nummer(trx) }))).toMatch(
        /toewijzing_aanbieder_een_per_beschikking/,
      );
      expect(String(await voegToe({ ...ander }))).toMatch(/toewijzing_aanbieder_nummer_uniek/);
    });
  });

  it('de check op eenheid en frequentie kent precies de lijsten van het domein', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      for (const [i, eenheid] of EENHEDEN.entries()) {
        const b = await beschikking(trx, `A-e${i}`);
        await trx
          .insertInto('toewijzing_aanbieder')
          .values({ ...b, ...TOEWIJZING, toewijzingsnummer: await nummer(trx), omvang_eenheid: eenheid })
          .execute();
      }
      for (const [i, frequentie] of FREQUENTIES.entries()) {
        const b = await beschikking(trx, `A-f${i}`);
        await trx
          .insertInto('toewijzing_aanbieder')
          .values({ ...b, ...TOEWIJZING, toewijzingsnummer: await nummer(trx), omvang_frequentie: frequentie })
          .execute();
      }
    });
  });

  it('een uitgaand bericht: een unieke identificatie per soort, de dagtekening is de dag van maken, één bij bekendmaking (R-033)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const t = await toewijzing(trx, 'A-1');
      const ander = await toewijzing(trx, 'A-2');
      const ident = id('UB').slice(-12);
      const voegToe = (waarden: object) =>
        probeer(trx, () =>
          trx
            .insertInto('uitgaand_bericht')
            .values({ ...BERICHT, toewijzing: t, identificatie: ident, ...waarden })
            .execute(),
        );

      expect(String(await voegToe({ toewijzing: id('bestaat-niet') }))).toMatch(/uitgaand_bericht_toewijzing_fkey/);
      expect(String(await voegToe({ soort: 'WMO305' }))).toMatch(/uitgaand_bericht_soort_geldig/);
      expect(String(await voegToe({ identificatie: 'dertienposities' }))).toMatch(
        /uitgaand_bericht_identificatie_geldig/,
      );
      expect(String(await voegToe({ identificatie: '' }))).toMatch(/uitgaand_bericht_identificatie_geldig/);
      expect(String(await voegToe({ aanleiding: 'zomaar' }))).toMatch(/uitgaand_bericht_aanleiding_geldig/);
      expect(String(await voegToe({ inhoud: '' }))).toMatch(/uitgaand_bericht_inhoud_begrensd/);
      // De dagtekening in Nederlandse tijd: 23:30 UTC op 14 februari is 15 februari in Nederland.
      expect(String(await voegToe({ dagtekening: '2027-02-14', gemaakt_op: '2027-02-14T23:30:00Z' }))).toMatch(
        /uitgaand_bericht_dagtekening_is_dag_van_maken/,
      );
      expect(await voegToe({ dagtekening: '2027-02-15', gemaakt_op: '2027-02-14T23:30:00Z' })).toBeUndefined();

      await bericht(trx, t, ident);
      // Dezelfde identificatie bij een andere toewijzing (TR056), en een tweede bericht bij bekendmaking.
      expect(String(await voegToe({ toewijzing: ander }))).toMatch(/uitgaand_bericht_identificatie_uniek/);
      expect(String(await voegToe({ identificatie: 'UB-2' }))).toMatch(/uitgaand_bericht_een_bij_bekendmaking/);
      // Opnieuw versturen: een nieuw bericht met een nieuwe identificatie bij dezelfde toewijzing.
      expect(await voegToe({ identificatie: 'UB-2', aanleiding: 'opnieuw versturen' })).toBeUndefined();
    });
  });

  it('een verzendpoging: elke poging een rij, hoogstens één aangenomen per bericht (optie 4A)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const b = await bericht(trx, await toewijzing(trx, 'A-1'), id('UB').slice(-12));
      const poging = (volgnummer: number, uitkomst: string, berichtId = b) =>
        probeer(trx, () =>
          trx
            .insertInto('verzendpoging')
            .values({ bericht: berichtId, volgnummer, tijdstip: '2027-02-15T10:05:00Z', uitkomst })
            .execute(),
        );

      expect(String(await poging(1, 'transportfout', id('bestaat-niet')))).toMatch(/verzendpoging_bericht_fkey/);
      expect(String(await poging(0, 'transportfout'))).toMatch(/verzendpoging_volgnummer_geldig/);
      expect(String(await poging(1, 'misschien'))).toMatch(/verzendpoging_uitkomst_geldig/);
      await trx
        .insertInto('verzendpoging')
        .values({ bericht: b, volgnummer: 1, tijdstip: '2027-02-15T10:05:00Z', uitkomst: 'transportfout' })
        .execute();
      await trx
        .insertInto('verzendpoging')
        .values({ bericht: b, volgnummer: 2, tijdstip: '2027-02-15T10:10:00Z', uitkomst: 'aangenomen' })
        .execute();
      expect(String(await poging(2, 'transportfout'))).toMatch(/verzendpoging_pk/);
      expect(String(await poging(3, 'aangenomen'))).toMatch(/verzendpoging_een_aangenomen/);
    });
  });

  it('een retourbericht: precies één per uitgaand bericht, codes alleen bij afkeur (R-032, IV028)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const b = await bericht(trx, await toewijzing(trx, 'A-1'), id('UB').slice(-12));
      const retour = (waarden: object) =>
        probeer(trx, () =>
          trx
            .insertInto('retourbericht')
            .values({
              bericht: b,
              uitkomst: 'goedgekeurd',
              identificatie_retour: 'RB-1',
              dagtekening_retour: '2027-02-16',
              ontvangen_op: '2027-02-16T08:00:00Z',
              ...waarden,
            })
            .execute(),
        );

      expect(String(await retour({ bericht: id('bestaat-niet') }))).toMatch(/retourbericht_bericht_fkey/);
      expect(String(await retour({ uitkomst: 'misschien' }))).toMatch(/retourbericht_uitkomst_geldig/);
      expect(String(await retour({ retourcodes: ['0001'] }))).toMatch(/retourbericht_codes_bij_uitkomst/);
      expect(String(await retour({ identificatie_retour: '' }))).toMatch(/retourbericht_identificatie_geldig/);
      expect(await retour({ uitkomst: 'afgekeurd', retourcodes: ['0001'] })).toBeUndefined();
      await trx
        .insertInto('retourbericht')
        .values({
          bericht: b,
          uitkomst: 'goedgekeurd',
          identificatie_retour: 'RB-1',
          dagtekening_retour: '2027-02-16',
          ontvangen_op: '2027-02-16T08:00:00Z',
        })
        .execute();
      expect(String(await retour({ uitkomst: 'afgekeurd', retourcodes: ['0001'] }))).toMatch(/retourbericht_pkey/);
    });
  });

  it('de reeksen: het toewijzingsnummer hoogstens negen cijfers, zonder opnieuw te beginnen; de app-rol mag eruit nemen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const { rows } = await sql<{ naam: string; max: string; rond: boolean }>`
        select sequencename as naam, max_value::text as max, cycle as rond from pg_sequences
        where schemaname = current_schema() and sequencename in ('toewijzingsnummer_reeks', 'berichtidentificatie_reeks')
        order by sequencename`.execute(trx);
      expect(rows).toEqual([
        { naam: 'berichtidentificatie_reeks', max: '9999999999', rond: false },
        { naam: 'toewijzingsnummer_reeks', max: '999999999', rond: false },
      ]);
      const { rows: gebruik } = await sql<{ rol: string; reeks: string; mag: boolean }>`
        select r as rol, s as reeks, has_sequence_privilege(r, s, 'USAGE') as mag
        from unnest(array['app_vlietdorp', 'ketenverzender_vlietdorp', 'kennisgever_vlietdorp']) r,
          unnest(array['toewijzingsnummer_reeks', 'berichtidentificatie_reeks']) s
        order by r, s`.execute(trx);
      expect(gebruik.map((g) => `${g.rol} ${g.reeks} ${g.mag}`)).toEqual([
        'app_vlietdorp berichtidentificatie_reeks true',
        'app_vlietdorp toewijzingsnummer_reeks true',
        'kennisgever_vlietdorp berichtidentificatie_reeks false',
        'kennisgever_vlietdorp toewijzingsnummer_reeks false',
        'ketenverzender_vlietdorp berichtidentificatie_reeks false',
        'ketenverzender_vlietdorp toewijzingsnummer_reeks false',
      ]);
    });
  });

  it('up mag twee keer en laat de configuratie en de wachtrij staan; down mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`update gemeente_instelling set gemeentecode = '9999'`.execute(trx);
      const t = await toewijzing(trx, 'A-1');
      await bericht(trx, t, id('UB').slice(-12));
      await m0032.up(trx);
      await m0032.up(trx);
      expect((await trx.selectFrom('gemeente_instelling').select('gemeentecode').execute())[0]?.gemeentecode).toBe(
        '9999',
      );
      expect(
        await trx.selectFrom('aanbieder').select('id').where('id', '=', 'aanbieder-vlietdorp').execute(),
      ).toHaveLength(1);
      expect(await trx.selectFrom('uitgaand_bericht').select('id').where('toewijzing', '=', t).execute()).toHaveLength(
        1,
      );

      // De taak `retourbericht` (migratie 0034) verwijst naar het uitgaande bericht: die gaat eerst terug.
      // Een product van Jeugd verwijst naar een aanbieder.
      await maakJeugdLeeg(trx);
      // Een beschikking per post houdt migratie 0059 tegen.
      await sql`truncate beschikking cascade`.execute(trx);
      await geefPogingenEenUitkomst(trx);
      await m0119.down(trx);
      await m0118.down(trx);
      await m0117.down(trx);
      await m0073.down(trx);
      await m0072.down(trx);
      await m0071.down(trx);
      await m0059.down(trx);
      await m0058.down(trx);
      await m0055.down(trx);
      await m0052.down(trx);
      await m0050.down(trx);
      await m0049.down(trx);
      await m0034.down(trx);
      await m0032.down(trx);
      await m0032.down(trx);
      const { rows } = await sql<{ aantal: string }>`
        select count(*) as aantal from pg_class where relnamespace = 'public'::regnamespace
          and relname = any(${[...ALLE, 'toewijzingsnummer_reeks', 'berichtidentificatie_reeks']}::text[])`.execute(
        trx,
      );
      expect(Number(rows[0]?.aantal)).toBe(0);
      expect(await rechten(trx, 'ketenverzender_vlietdorp', ['audit'])).toEqual({ audit: '' });

      await m0032.up(trx);
      expect(await rechten(trx, 'app_vlietdorp', ['toewijzing_aanbieder'])).toEqual({ toewijzing_aanbieder: 'SI' });
      expect(await rechten(trx, 'ketenverzender_vlietdorp', ['audit', 'verzendpoging'])).toEqual({
        audit: 'I',
        verzendpoging: 'SI',
      });
      expect((await trx.selectFrom('gemeente_instelling').select('gemeentecode').execute())[0]?.gemeentecode).toBe(
        '0518',
      );
    });
  });

  it('up weigert als de rol van de verzender ontbreekt, met de aanwijzing voor het volume', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`alter role ketenverzender_vlietdorp rename to ketenverzender_weg`.execute(trx);
      expect(String(await probeer(trx, () => m0032.up(trx)))).toMatch(
        /rol ketenverzender_vlietdorp ontbreekt.*pnpm infra:down/,
      );
    });
  });
});
