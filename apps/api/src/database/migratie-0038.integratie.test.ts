import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import * as m0038 from './migraties/0038-vernietigen.js';
import type { Schema } from './schema.js';

// Migratie 0038 (R-035 en R-036; ADR-0041, optie 1A, 3A en 4A): het oordeel, de verklaring van vernietiging en wat
// er nog uit de objectopslag weg moet. Wat elke rol mag, wat de tabellen afdwingen, en dat up herhaalbaar is
// (LES-0014). Als beheerrol in één transactie die altijd teruggaat (LES-0011). Alle ID's zijn verzonnen; er staat
// geen persoon in.
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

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

const TABELLEN = ['vernietigingsoordeel', 'vernietigingsverklaring', 'te_vernietigen_object'] as const;
type Tabel = (typeof TABELLEN)[number];

/** De rechten van de rol op de tabel, als `S`, `I`, `U`, `D` en `T`. */
async function rechten(trx: Transaction<Schema>, rol: string, tabel: Tabel | 'audit' | 'melding'): Promise<string> {
  const { rows } = await sql<{ rechten: string | null }>`
    select string_agg(left(p, 1), '' order by o)
      filter (where has_table_privilege(${rol}, ${tabel}, p)) as rechten
    from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) with ordinality as x(p, o)`.execute(trx);
  return rows[0]?.rechten ?? '';
}

/** Voert de opdracht uit achter een savepoint en geeft de naam van de constraint die weigert, of undefined. */
async function geweigerdDoor(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string | undefined> {
  await sql`savepoint probeer`.execute(trx);
  const fout = await opdracht().then(
    () => undefined,
    (f: unknown) => f,
  );
  await sql`rollback to savepoint probeer`.execute(trx);
  return fout === undefined ? undefined : String((fout as { constraint?: string }).constraint ?? fout);
}

const AKKOORD = {
  zaak: 'M-proef-0038',
  oordeel: 'akkoord',
  reden: null,
  einddatum: null,
  door: 'TL-proef',
  tijdstip: '2042-03-02T09:00:00Z',
  laatste_wijziging: '2027-03-01',
};

const UITZONDERING = {
  ...AKKOORD,
  oordeel: 'uitzondering',
  reden: 'Synthetische reden',
  einddatum: '2043-03-02',
};

const VERKLARING = {
  zaak: 'M-proef-0038',
  categorie: '8.1.1',
  omschrijving: 'Wmo-voorziening verstrekt',
  bewaartermijn_jaren: 15,
  grondslag: 'Wmo 2015 art. 5.3.4',
  laatste_wijziging: '2027-03-01',
  vroegste_dag: '2042-03-01',
  aanleiding: 'termijn verstreken',
  akkoord_door: 'TL-proef',
  akkoord_op: '2042-03-02T09:00:00Z',
  vernietigd_op: '2042-03-03T09:00:00Z',
  systeem: 'uitvoeringsplatform',
  versie: 'proef',
  wijze: 'verwijderd uit de database en de objectopslag, met alle versies',
  aantal_documenten: 1,
};

const oordeel = (trx: Transaction<Schema>, rij: Record<string, unknown>) => () =>
  trx
    .insertInto('vernietigingsoordeel')
    .values(rij as never)
    .execute();
const verklaring = (trx: Transaction<Schema>, rij: Record<string, unknown>) => () =>
  trx
    .insertInto('vernietigingsverklaring')
    .values(rij as never)
    .execute();

describe('migratie 0038: het oordeel, de verklaring van vernietiging en de objecten die nog weg moeten', () => {
  it('de app-rol voegt een oordeel toe en leest de oordelen, en verder niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'app_vlietdorp', 'vernietigingsoordeel')).toBe('SI');
      expect(await rechten(trx, 'app_vlietdorp', 'vernietigingsverklaring')).toBe('');
      expect(await rechten(trx, 'app_vlietdorp', 'te_vernietigen_object')).toBe('');
    });
  });

  it('de vernietiger leest de oordelen, voegt een verklaring en een object toe, en mag niets met de audit dan toevoegen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'vernietigingsoordeel')).toBe('S');
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'vernietigingsverklaring')).toBe('SI');
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'te_vernietigen_object')).toBe('SID');
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'audit')).toBe('I');
      // Het recht om de rijen van een zaak te verwijderen komt van migratie 0039; lezen en wijzigen mag ze de tabel niet.
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'melding')).toBe('D');
      const { rows } = await sql<{ kolom: string }>`
        select column_name as kolom from information_schema.column_privileges
        where grantee = 'vernietiger_vlietdorp' and table_name = 'vernietigingsverklaring'
          and privilege_type = 'UPDATE'`.execute(trx);
      expect(rows).toEqual([{ kolom: 'objecten_verwijderd_op' }]);
    });
  });

  it('de kennisgever, teambeheer en de ketenverzender krijgen niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      for (const rol of ['kennisgever_vlietdorp', 'teambeheer_vlietdorp', 'ketenverzender_vlietdorp']) {
        for (const tabel of TABELLEN) expect(await rechten(trx, rol, tabel), `${rol} op ${tabel}`).toBe('');
      }
    });
  });

  it('een oordeel is een akkoord zonder reden, of een uitzondering met een reden en een einddatum in de toekomst', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const compleet = 'vernietigingsoordeel_uitzondering_met_reden_en_einddatum';
      expect(await geweigerdDoor(trx, oordeel(trx, AKKOORD))).toBeUndefined();
      expect(await geweigerdDoor(trx, oordeel(trx, UITZONDERING))).toBeUndefined();
      expect(await geweigerdDoor(trx, oordeel(trx, { ...AKKOORD, oordeel: 'afgekeurd' }))).toBe(
        'vernietigingsoordeel_oordeel_geldig',
      );
      expect(await geweigerdDoor(trx, oordeel(trx, { ...AKKOORD, reden: 'Toch een reden' }))).toBe(compleet);
      expect(await geweigerdDoor(trx, oordeel(trx, { ...UITZONDERING, reden: null }))).toBe(compleet);
      expect(await geweigerdDoor(trx, oordeel(trx, { ...UITZONDERING, reden: ' ' }))).toBe(compleet);
      expect(await geweigerdDoor(trx, oordeel(trx, { ...UITZONDERING, reden: 'x'.repeat(501) }))).toBe(compleet);
      expect(await geweigerdDoor(trx, oordeel(trx, { ...UITZONDERING, einddatum: null }))).toBe(compleet);
      // De dag van het oordeel zelf is geen toekomst.
      expect(await geweigerdDoor(trx, oordeel(trx, { ...UITZONDERING, einddatum: '2042-03-02' }))).toBe(compleet);
      expect(await geweigerdDoor(trx, oordeel(trx, { ...AKKOORD, door: ' ' }))).toBe(
        'vernietigingsoordeel_door_gevuld',
      );
      expect(await geweigerdDoor(trx, oordeel(trx, { ...AKKOORD, zaak: '' }))).toBe('vernietigingsoordeel_zaak_gevuld');
      expect(await geweigerdDoor(trx, oordeel(trx, { ...AKKOORD, laatste_wijziging: '2042-03-03' }))).toBe(
        'vernietigingsoordeel_wijziging_niet_na_oordeel',
      );
    });
  });

  it('het laatste oordeel heeft het hoogste volgnummer, ook op hetzelfde tijdstip', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await oordeel(trx, UITZONDERING)();
      await oordeel(trx, AKKOORD)();
      const rijen = await trx
        .selectFrom('vernietigingsoordeel')
        .select('oordeel')
        .where('zaak', '=', AKKOORD.zaak)
        .orderBy('volgnummer', 'desc')
        .execute();
      expect(rijen.map((r) => r.oordeel)).toEqual(['akkoord', 'uitzondering']);
    });
  });

  it('een verklaring: één per zaak, na de vroegste dag, na het akkoord, en alleen een geldige rij', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await geweigerdDoor(trx, verklaring(trx, { ...VERKLARING, aanleiding: 'op verzoek' }))).toBe(
        'vernietigingsverklaring_aanleiding_geldig',
      );
      // Op de vroegste dag zelf nog niet (R-035); de dag erna wel. In Nederlandse tijd.
      const vroegAkkoord = { ...VERKLARING, akkoord_op: '2042-03-01T08:00:00Z' };
      expect(
        await geweigerdDoor(trx, verklaring(trx, { ...vroegAkkoord, vernietigd_op: '2042-03-01T22:59:00Z' })),
      ).toBe('vernietigingsverklaring_na_de_vroegste_dag');
      expect(
        await geweigerdDoor(trx, verklaring(trx, { ...vroegAkkoord, vernietigd_op: '2042-03-01T23:01:00Z' })),
      ).toBeUndefined();
      expect(await geweigerdDoor(trx, verklaring(trx, { ...VERKLARING, akkoord_op: '2042-03-04T09:00:00Z' }))).toBe(
        'vernietigingsverklaring_akkoord_voor_vernietigen',
      );
      expect(await geweigerdDoor(trx, verklaring(trx, { ...VERKLARING, vroegste_dag: '2027-03-01' }))).toBe(
        'vernietigingsverklaring_dag_na_wijziging',
      );
      expect(await geweigerdDoor(trx, verklaring(trx, { ...VERKLARING, aantal_documenten: -1 }))).toBe(
        'vernietigingsverklaring_aantal_geldig',
      );
      for (const veld of ['categorie', 'omschrijving', 'grondslag', 'akkoord_door', 'systeem', 'versie', 'wijze']) {
        expect(await geweigerdDoor(trx, verklaring(trx, { ...VERKLARING, [veld]: ' ' })), veld).toBe(
          `vernietigingsverklaring_${veld}_gevuld`,
        );
      }
      expect(await geweigerdDoor(trx, verklaring(trx, VERKLARING))).toBeUndefined();
      await verklaring(trx, VERKLARING)();
      expect(await geweigerdDoor(trx, verklaring(trx, VERKLARING))).toBe('vernietigingsverklaring_pkey');
    });
  });

  it('een verklaring verandert niet; alleen "objecten verwijderd" wordt één keer gezet, niet vóór het vernietigen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await verklaring(trx, VERKLARING)();
      const zet = (waarden: Record<string, unknown>) => () =>
        trx
          .updateTable('vernietigingsverklaring')
          .set(waarden as never)
          .where('zaak', '=', VERKLARING.zaak)
          .execute();
      const vast = 'vernietigingsverklaring_verandert_niet';
      expect(await geweigerdDoor(trx, zet({ aantal_documenten: 0 }))).toBe(vast);
      expect(await geweigerdDoor(trx, zet({ akkoord_door: 'TL-ander' }))).toBe(vast);
      expect(await geweigerdDoor(trx, zet({ objecten_verwijderd_op: '2042-03-03T08:59:00Z' }))).toBe(
        'vernietigingsverklaring_objecten_na_vernietigen',
      );
      await zet({ objecten_verwijderd_op: '2042-03-03T09:00:05Z' })();
      expect(await geweigerdDoor(trx, zet({ objecten_verwijderd_op: '2042-03-04T09:00:00Z' }))).toBe(vast);
      expect(await geweigerdDoor(trx, zet({ objecten_verwijderd_op: null }))).toBe(vast);
    });
  });

  it('een object dat nog weg moet, hoort bij een verklaring en staat er één keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const object = (zaak: string, objectsleutel: string) => () =>
        trx.insertInto('te_vernietigen_object').values({ zaak, objectsleutel }).execute();
      expect(await geweigerdDoor(trx, object(VERKLARING.zaak, 'proef/sleutel'))).toBe(
        'te_vernietigen_object_zaak_fkey',
      );
      await verklaring(trx, VERKLARING)();
      await object(VERKLARING.zaak, 'proef/sleutel')();
      expect(await geweigerdDoor(trx, object(VERKLARING.zaak, 'proef/sleutel'))).toBe('te_vernietigen_object_pk');
      expect(await geweigerdDoor(trx, object(VERKLARING.zaak, ' '))).toBe('te_vernietigen_object_sleutel_gevuld');
    });
  });

  it('up mag twee keer en laat de rijen staan; down mag twee keer; daarna weer up (LES-0014)', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await oordeel(trx, AKKOORD)();
      await verklaring(trx, VERKLARING)();
      await m0038.up(trx);
      await m0038.up(trx);
      expect(
        await trx.selectFrom('vernietigingsoordeel').select('zaak').where('zaak', '=', AKKOORD.zaak).execute(),
      ).toEqual([{ zaak: AKKOORD.zaak }]);
      expect(
        await geweigerdDoor(trx, () => trx.updateTable('vernietigingsverklaring').set({ versie: 'x' }).execute()),
      ).toBe('vernietigingsverklaring_verandert_niet');
      await m0038.down(trx);
      await m0038.down(trx);
      const { rows } = await sql<{ aantal: string }>`
        select count(*) as aantal from pg_class
        where relnamespace = 'public'::regnamespace and relname = any(${[...TABELLEN]})`.execute(trx);
      expect(Number(rows[0]?.aantal)).toBe(0);
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'audit')).toBe('');
      await m0038.up(trx);
      expect(await rechten(trx, 'app_vlietdorp', 'vernietigingsoordeel')).toBe('SI');
      expect(await rechten(trx, 'vernietiger_vlietdorp', 'audit')).toBe('I');
    });
  });

  it('up weigert als de rol van de vernietiger ontbreekt: een volume van vóór deze migratie', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0038.down(trx);
      await sql`alter role vernietiger_vlietdorp rename to vernietiger_vlietdorp_weg`.execute(trx);
      await expect(m0038.up(trx)).rejects.toThrow(/rol vernietiger_vlietdorp ontbreekt/);
    });
  });
});
