import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0095 from './migraties/0095-inkomen-aanvullen.js';
import type { Schema } from './schema.js';

// Migratie 0095 (R-061 en R-063 van inkomen; ADR-0047): om aanvulling vragen. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx, (await zetBijstandsaanvraagKlaar(trx, randomUUID())).aanvraag);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const RAAD = 'besluit van de Raad';
const vraag = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensaanvulling')
    .values({
      aanvraag,
      stukken: [RAAD],
      gevraagd_op: '2027-02-10',
      uiterlijk: '2027-02-24',
      actor: 'u-ivo',
      tijdstip: '2027-02-10T10:00:00Z',
      ...anders,
    })
    .execute();
const ontvang = (trx: Transaction<Schema>, aanvraag: string, soort = RAAD) =>
  trx
    .insertInto('inkomensontvangst')
    .values({ aanvraag, soort, ontvangen_op: '2027-02-15', actor: 'u-ivo', tijdstip: '2027-02-15T10:00:00Z' })
    .execute();

describe('migratie 0095: om aanvulling vragen bij bijzondere bijstand', () => {
  it('één vraag per aanvraag, met stukken uit de lijst en een latere dag', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const poging = (anders: object) => fout(trx, () => vraag(trx, aanvraag, anders));
      expect(await poging({ stukken: [] })).toContain('stukken_geldig');
      expect(await poging({ stukken: ['paspoort'] })).toContain('stukken_geldig');
      expect(await poging({ uiterlijk: '2027-02-10' })).toContain('uiterlijk_geldig');
      await vraag(trx, aanvraag, { stukken: [RAAD, 'bewijs van inkomen', 'nota van de advocaat'] });
      expect(await poging({})).toContain('inkomensaanvulling_pkey');
    });
  });

  it('een ontvangst hoort bij een vraag', async () => {
    await inTransactie(async (trx, aanvraag) => {
      expect(await fout(trx, () => ontvang(trx, aanvraag))).toContain('foreign key');
      await vraag(trx, aanvraag);
      expect(await fout(trx, () => ontvang(trx, aanvraag, 'paspoort'))).toContain('soort_geldig');
      await ontvang(trx, aanvraag);
      expect(await fout(trx, () => ontvang(trx, aanvraag))).toContain('inkomensontvangst_pkey');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert (ADR-0050)', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensaanvulling', 'inkomensontvangst']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensaanvulling INSERT',
      'inkomen inkomensaanvulling SELECT',
      'inkomen inkomensontvangst INSERT',
      'inkomen inkomensontvangst SELECT',
      'vernietiger inkomensaanvulling DELETE',
      'vernietiger inkomensontvangst DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er om is gevraagd, of er een ander stuk of bericht is', async () => {
    await inTransactie(async (trx) => {
      await sql`truncate inkomensaanvraag cascade`.execute(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await vraag(trx, aanvraag);
      await m0095.up(trx);
      expect(await fout(trx, () => m0095.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensaanvulling cascade`.execute(trx);
      const bericht = () =>
        trx
          .insertInto('inkomensbericht')
          .values({
            id: randomUUID(),
            aanvraag,
            soort: 'aanvulling gevraagd',
            inhoud: '{}',
            datum: '2027-02-24',
            toegankelijk_op: '2027-02-10T10:00:00Z',
          })
          .execute();
      await sql`savepoint bericht`.execute(trx);
      await bericht();
      expect(await fout(trx, () => m0095.down(trx))).toContain('dat gaat niet weg');
      await sql`rollback to savepoint bericht`.execute(trx);
      await m0095.down(trx);
      await m0095.down(trx);
      expect(await fout(trx, bericht)).toContain('inkomensbericht_soort_geldig');
      await m0095.up(trx);
      await vraag(trx, aanvraag);
    });
  });
});
