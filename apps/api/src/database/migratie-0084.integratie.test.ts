import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0084 from './migraties/0084-versie-en-rol-bij-besluit.js';
import type { Schema } from './schema.js';

// Migratie 0084 (R-030 van wmo-aanvraag, R-043 van jeugd; ADR-0037 en ADR-0042, aanvulling 2026-12-25; AUD-073): bij een besluit staan de versie
// van het programma en de rol. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const TABELLEN = ['beschikking', 'jeugdbesluit'] as const;
const ROLLEN = { beschikking: 'besluitvormer', jeugdbesluit: 'jeugdbesluitvormer' } as const;
const AANVRAAG = { beschikking: 'A-0084', jeugdbesluit: 'JA-0084' } as const;

/** Per domein een eigen besluit, zoals een besluit van vóór deze migratie. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetJeugdbesluitKlaar(trx, '0084');
      await trx
        .insertInto('melding')
        .values({ id: 'M-0084', meldingsdatum: '2027-02-08', team: 'standaard' })
        .execute();
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0084', 'M-0084', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
        values ('A-0084', 1, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
      await sql`insert into aanbieding (aanvraag, volgnummer, aangeboden_door, aangeboden_op)
        values ('A-0084', 1, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
      await sql`insert into beschikking (aanvraag, volgnummer, inhoud, sjabloonversie, toets, kanaal, dagtekening, vastgesteld_op, vastgesteld_door)
        values ('A-0084', 1, '{}', '2026-12', 'altijd', 'post', '2027-02-15', '2027-02-15T10:00:00Z', 'T-1')`.execute(
        trx,
      );
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. Wat lukte, gaat ook terug. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const vul = (
  trx: Transaction<Schema>,
  tabel: (typeof TABELLEN)[number],
  programmaversie: string | null,
  rol: string | null,
) =>
  sql`update ${sql.table(tabel)} set programmaversie = ${programmaversie}, rol = ${rol}
    where aanvraag = ${AANVRAAG[tabel]}`.execute(trx);

const kolommen = async (trx: Transaction<Schema>): Promise<string[]> =>
  (
    await sql<{ kolom: string }>`select table_name || '.' || column_name as kolom from information_schema.columns
      where table_schema = 'public' and table_name in ('beschikking', 'jeugdbesluit') and column_name in ('programmaversie', 'rol')
      order by 1`.execute(trx)
  ).rows.map((r) => r.kolom);

/** In een draaiende omgeving staan er al besluiten met een versie (LES-0011); hier telt alleen het schema. */
async function zonderVersies(trx: Transaction<Schema>): Promise<void> {
  for (const tabel of TABELLEN)
    await sql`update ${sql.table(tabel)} set programmaversie = null, rol = null`.execute(trx);
}

describe('migratie 0084: de versie en de rol bij een besluit', () => {
  it('een besluit van ervoor houdt beide velden leeg', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0084.up(trx);
      for (const tabel of TABELLEN) {
        const { rows } = await sql`select programmaversie, rol from ${sql.table(tabel)}
          where aanvraag = ${AANVRAAG[tabel]}`.execute(trx);
        expect(rows).toEqual([{ programmaversie: null, rol: null }]);
      }
    });
  });

  it.each(TABELLEN)('%s: allebei of geen van beide, met de rol van het domein', async (tabel) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rol = ROLLEN[tabel];
      const ander = tabel === 'beschikking' ? ROLLEN.jeugdbesluit : ROLLEN.beschikking;
      expect(await foutVan(trx, () => vul(trx, tabel, '4ae466f', rol))).toBe('');
      expect(await foutVan(trx, () => vul(trx, tabel, 'onbekend', rol))).toBe('');
      for (const [versie, inRol] of [
        ['4ae466f', null],
        [null, rol],
        ['4ae466f', ander],
        ['4ae466f', 'consulent'],
        ['', rol],
        ['met spatie', rol],
        ['a'.repeat(101), rol],
      ] as const) {
        expect(await foutVan(trx, () => vul(trx, tabel, versie, inRol)), `${versie} ${inRol}`).toContain(
          `${tabel}_versie_en_rol`,
        );
      }
    });
  });

  it.each(TABELLEN)('%s: de app-rol leest de velden, en wijzigt ze niet', async (tabel) => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role app_vlietdorp`.execute(trx);
      expect(
        await foutVan(trx, () => sql`select programmaversie, rol from ${sql.table(tabel)} limit 1`.execute(trx)),
      ).toBe('');
      expect(await foutVan(trx, () => vul(trx, tabel, 'onbekend', ROLLEN[tabel]))).toContain('permission denied');
      await sql`reset role`.execute(trx);
    });
  });

  it('up mag twee keer; down weigert zolang een besluit een versie draagt, en mag anders twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderVersies(trx);
      await m0084.up(trx);
      await m0084.up(trx);
      for (const tabel of TABELLEN) {
        expect(
          await foutVan(trx, async () => {
            await vul(trx, tabel, '4ae466f', ROLLEN[tabel]);
            await m0084.down(trx);
          }),
        ).toContain('gaat niet ongemerkt weg');
      }
      await m0084.down(trx);
      await m0084.down(trx);
      expect(await kolommen(trx)).toEqual([]);
      await m0084.up(trx);
      expect(await kolommen(trx)).toEqual([
        'beschikking.programmaversie',
        'beschikking.rol',
        'jeugdbesluit.programmaversie',
        'jeugdbesluit.rol',
      ]);
    });
  });
});
