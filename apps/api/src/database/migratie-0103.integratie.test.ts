import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0103 from './migraties/0103-betaler.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0103 (R-069 van inkomen; ADR-0049, ADR-0050): wat het betaalproces ziet en mag. Als beheerrol in een transactie die altijd teruggaat (LES-0011).

let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const DINSDAG = '2027-03-02T10:00:00Z';
const WOENSDAG = '2027-03-03T10:00:00Z';

const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

const metOpdracht = (
  werk: (trx: Transaction<Schema>, kenmerk: string, aanvraag: string) => Promise<void>,
  opties: { readonly vrijgegeven?: boolean } = {},
) =>
  inTransactie(async (trx) => {
    const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
    await werk(trx, await zetBetaalopdrachtKlaar(trx, aanvraag, opties), aanvraag);
  });

const poging = (trx: Transaction<Schema>, kenmerk: string, nummer = 1) =>
  trx.insertInto('betaalpoging').values({ kenmerk, nummer, rekening: 1, tijdstip: DINSDAG }).execute();
const antwoord = (
  trx: Transaction<Schema>,
  kenmerk: string,
  volgnummer: number,
  soort: string,
  pogingnummer?: number,
) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, poging: pogingnummer ?? null, soort, reden: null, ontvangen_op: DINSDAG })
    .execute();
const beslissing = (trx: Transaction<Schema>, kenmerk: string) =>
  trx
    .insertInto('betaalbeslissing')
    .values({ kenmerk, poging: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: WOENSDAG })
    .execute();

/** Wat de rol van het betaalproces ziet; `aanbieden` alleen of de rij er is. */
async function ziet(trx: Transaction<Schema>, kenmerk: string) {
  await sql`set local role betaler_vlietdorp`.execute(trx);
  const staat = await trx
    .selectFrom('betaling_voor_betaler')
    .select(['pogingen', 'antwoorden', 'standen', 'niet_bekend'])
    .where('kenmerk', '=', kenmerk)
    .executeTakeFirst();
  const aanbieden = await trx
    .selectFrom('betaling_om_aan_te_bieden')
    .selectAll()
    .where('kenmerk', '=', kenmerk)
    .executeTakeFirst();
  await sql`reset role`.execute(trx);
  return { staat, aanbieden: aanbieden !== undefined, opdracht: aanbieden };
}

describe('migratie 0103: de rol van het betaalproces', () => {
  it('ziet een opdracht pas na de vrijgave, met alleen wat een betaling nodig heeft', async () => {
    await metOpdracht(
      async (trx, kenmerk) => {
        expect(await ziet(trx, kenmerk)).toMatchObject({ staat: undefined, aanbieden: false });
      },
      { vrijgegeven: false },
    );
    await metOpdracht(async (trx, kenmerk) => {
      expect(await ziet(trx, kenmerk)).toEqual({
        staat: { pogingen: 0, antwoorden: 0, standen: [], niet_bekend: false },
        aanbieden: true,
        opdracht: {
          kenmerk,
          rekening: 1,
          rekeningnummer: 'NL91ABNA0417164300',
          naam: 'Nora Synthetisch',
          bedrag: 19_600,
        },
      });
    });
  });

  it('ziet naam, nummer en bedrag niet meer na een poging, tot een mens beslist dat ze nog een keer mag', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await poging(trx, kenmerk);
      expect(await ziet(trx, kenmerk)).toMatchObject({ staat: { pogingen: 1, niet_bekend: false }, aanbieden: false });
      await antwoord(trx, kenmerk, 1, 'niet bekend', 1);
      expect(await ziet(trx, kenmerk)).toMatchObject({
        staat: { antwoorden: 1, standen: [], niet_bekend: true },
        aanbieden: false,
      });
      await beslissing(trx, kenmerk);
      expect(await ziet(trx, kenmerk)).toMatchObject({ aanbieden: true });
      await poging(trx, kenmerk, 2);
      expect(await ziet(trx, kenmerk)).toMatchObject({ staat: { pogingen: 2, niet_bekend: false }, aanbieden: false });
    });
  });

  it('volgt een uitgevoerde betaling, en niet meer wat is teruggeboekt of geweigerd', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'aangenomen');
      await antwoord(trx, kenmerk, 2, 'uitgevoerd');
      expect(await ziet(trx, kenmerk)).toMatchObject({
        staat: { standen: ['aangenomen', 'uitgevoerd'] },
        aanbieden: false,
      });
      await antwoord(trx, kenmerk, 3, 'teruggeboekt');
      expect((await ziet(trx, kenmerk)).staat).toBeUndefined();
    });
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'geweigerd');
      expect((await ziet(trx, kenmerk)).staat).toBeUndefined();
    });
  });

  it('zonder besluit, na een herstel, is er niets om aan te bieden', async () => {
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await trx.deleteFrom('inkomensbekendmaking').where('aanvraag', '=', aanvraag).execute();
      expect(await ziet(trx, kenmerk)).toMatchObject({ staat: { pogingen: 0 }, aanbieden: false });
    });
  });

  it('mag alleen dit, en ziet in de audit niets', async () => {
    const { rows } = await sql<{ recht: string }>`
      select c.relname || ' ' || p as recht
      from pg_class c, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'p', 'm')
        and has_table_privilege('betaler_vlietdorp', c.oid, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'audit INSERT',
      // Het lezen van de lijst na een herstel, vanaf migratie 0106.
      'bekend_betaalkenmerk SELECT',
      'betaalantwoord INSERT',
      'betaallijst INSERT',
      'betaallijst_te_lezen SELECT',
      'betaalpoging INSERT',
      // Het vergelijken na een herstel, vanaf migratie 0105.
      'betaalvergelijking INSERT',
      'betaling_om_aan_te_bieden SELECT',
      'betaling_voor_betaler SELECT',
      'gevonden_betaling INSERT',
    ]);
    const kolommen = await sql<{ aantal: number }>`
      select count(*)::int as aantal from information_schema.column_privileges
      where grantee = 'betaler_vlietdorp' and privilege_type = 'SELECT'
        and table_name not in ('betaling_om_aan_te_bieden', 'betaling_voor_betaler', 'bekend_betaalkenmerk', 'betaallijst_te_lezen')`.execute(
      db,
    );
    expect(kolommen.rows[0]?.aantal).toBe(0);
  });

  it('up mag twee keer, down ook, en up weigert zonder de rol', async () => {
    await inTransactie(async (trx) => {
      await maakInkomenLeeg(trx);
      await m0112.down(trx);
      await m0110.down(trx);
      await m0109.down(trx);
      await m0108.down(trx);
      await m0107.down(trx);
      await m0106.down(trx);
      await m0105.down(trx);
      await m0103.up(trx);
      await m0103.down(trx);
      await m0103.down(trx);
      await sql`savepoint zonder`.execute(trx);
      await sql`alter role betaler_vlietdorp rename to betaler_weg`.execute(trx);
      await expect(m0103.up(trx)).rejects.toThrow('rol betaler_vlietdorp ontbreekt');
      await sql`rollback to savepoint zonder`.execute(trx);
      await m0103.up(trx);
    });
  });
});
