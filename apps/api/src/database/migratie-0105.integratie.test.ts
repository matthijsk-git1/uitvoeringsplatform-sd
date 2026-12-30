import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBetaalopdrachtKlaar, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0105 (R-069 van inkomen; ADR-0049, "Na een herstel"; V-I10): het betalen staat stil tot een mens het weer aanzet. Als beheerrol in een transactie die
// altijd teruggaat (LES-0011), zonder andere aanvragen: de toets op hervatten kijkt naar elke opdracht van de gemeente. Synthetische gegevens.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const NU = '2027-03-03T10:00:00Z';
const LATER = '2027-03-08T10:00:00Z';

/** Een vrijgegeven opdracht, en een herstel van daarna. */
const metOpdracht = async (werk: (trx: Transaction<Schema>, kenmerk: string, aanvraag: string) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await maakInkomenLeeg(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await werk(trx, await zetBetaalopdrachtKlaar(trx, aanvraag), aanvraag);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

async function fout(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const stop = (trx: Transaction<Schema>, id = 'BS-1', anders: object = {}) =>
  trx
    .insertInto('betaalstop')
    .values({ id, journaal_bekend: true, sinds: NU, begonnen_op: NU, actor: 'beheer', ...anders })
    .execute();
const vergeleken = (trx: Transaction<Schema>, kenmerk: string, bij = 'BS-1') =>
  trx.insertInto('betaalvergelijking').values({ stop: bij, kenmerk, uitkomst: 'gelijk', tijdstip: NU }).execute();
const DOOR = { actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: LATER };
const nagegaan = (trx: Transaction<Schema>, kenmerk: string, bij = 'BS-1') =>
  trx
    .insertInto('betaling_nagegaan')
    .values({ stop: bij, kenmerk, ...DOOR })
    .execute();
const hervat = (trx: Transaction<Schema>, bij = 'BS-1') =>
  trx
    .insertInto('betaalhervatting')
    .values({ stop: bij, ...DOOR })
    .execute();
const poging = (trx: Transaction<Schema>, kenmerk: string, nummer = 1) =>
  trx.insertInto('betaalpoging').values({ kenmerk, nummer, rekening: 1, tijdstip: NU }).execute();
const antwoord = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, soort: string, anders: object = {}) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, soort, poging: null, reden: null, ontvangen_op: NU, ...anders })
    .execute();
const vervang = (trx: Transaction<Schema>, aanvraag: string, vervangt: string | null, anders: object = {}) =>
  trx
    .insertInto('betaalopdracht')
    .values({
      kenmerk: randomUUID().replaceAll('-', ''),
      aanvraag,
      besluit: 1,
      bedrag: 19_600,
      naam: 'Nora Synthetisch',
      actor: 'u-ines',
      klaargezet_op: LATER,
      vervangt,
      ...anders,
    })
    .execute();
/** Na het herstel is het besluit weg, of opnieuw genomen op `LATER`, met een eigen bedrag. */
const besluitWeg = (trx: Transaction<Schema>, aanvraag: string) =>
  trx.deleteFrom('inkomensbekendmaking').where('aanvraag', '=', aanvraag).execute();
const besluitOpnieuw = async (trx: Transaction<Schema>, aanvraag: string, bedrag = 19_600) => {
  await sql`update inkomensbekendmaking set tijdstip = ${LATER} where aanvraag = ${aanvraag}`.execute(trx);
  await sql`alter table inkomensbesluit disable trigger user`.execute(trx);
  await sql`update inkomensbesluit set bedrag = ${bedrag} where aanvraag = ${aanvraag}`.execute(trx);
  await sql`alter table inkomensbesluit enable trigger user`.execute(trx);
};

async function ziet(trx: Transaction<Schema>, kenmerk: string) {
  await sql`set local role betaler_vlietdorp`.execute(trx);
  const staat = await trx
    .selectFrom('betaling_voor_betaler')
    .select('te_vergelijken')
    .where('kenmerk', '=', kenmerk)
    .executeTakeFirst();
  const aanbieden = await trx
    .selectFrom('betaling_om_aan_te_bieden')
    .select('kenmerk')
    .where('kenmerk', '=', kenmerk)
    .executeTakeFirst();
  await sql`reset role`.execute(trx);
  return { vergelijken: staat?.te_vergelijken, aanbieden: aanbieden !== undefined };
}

describe('migratie 0105: het betalen staat stil na een herstel', () => {
  it('V-I10 zolang er een stop is, gaat er niets uit en komt er geen poging; na het hervatten wel', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      expect(await ziet(trx, kenmerk)).toEqual({ vergelijken: null, aanbieden: true });
      await stop(trx);
      expect(await ziet(trx, kenmerk)).toEqual({ vergelijken: 'BS-1', aanbieden: false });
      expect(await fout(trx, () => poging(trx, kenmerk))).toContain('staat stil na een herstel');
      expect(await fout(trx, () => hervat(trx))).toContain('nog niet elke opdracht');
      await vergeleken(trx, kenmerk);
      expect(await ziet(trx, kenmerk)).toEqual({ vergelijken: null, aanbieden: false });
      await hervat(trx);
      expect(await ziet(trx, kenmerk)).toEqual({ vergelijken: null, aanbieden: true });
      await poging(trx, kenmerk);
    });
  });

  it('een opdracht zonder vrijgave wordt tijdens de stop ook vergeleken, een met een eindstand niet', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await trx.deleteFrom('betaalvrijgave').where('kenmerk', '=', kenmerk).execute();
      expect((await ziet(trx, kenmerk)).vergelijken).toBeUndefined();
      await stop(trx);
      expect((await ziet(trx, kenmerk)).vergelijken).toBe('BS-1');
      await antwoord(trx, kenmerk, 1, 'uitgevoerd');
      expect((await ziet(trx, kenmerk)).vergelijken).toBeNull();
      await hervat(trx);
    });
  });

  it('na een tweede herstel telt alleen een vergelijking van daarna, en gaan beide stops dicht', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await stop(trx);
      await vergeleken(trx, kenmerk);
      await stop(trx, 'BS-2', { begonnen_op: LATER });
      expect((await ziet(trx, kenmerk)).vergelijken).toBe('BS-2');
      expect(await fout(trx, () => hervat(trx))).toContain('nog niet elke opdracht');
      await vergeleken(trx, kenmerk, 'BS-2');
      await hervat(trx, 'BS-2');
      expect((await ziet(trx, kenmerk)).aanbieden).toBe(false);
      await hervat(trx);
      expect((await ziet(trx, kenmerk)).aanbieden).toBe(true);
    });
  });

  it('kende de database de back-up niet, dan kan het betalen niet aan', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await stop(trx, 'BS-1', { journaal_bekend: false });
      await vergeleken(trx, kenmerk);
      expect(await fout(trx, () => hervat(trx))).toContain('zijn niet bekend');
    });
  });

  it.each([
    ['een poging zonder antwoord', async (trx: Transaction<Schema>, k: string) => poging(trx, k), true],
    ['uitgevoerd', async (trx: Transaction<Schema>, k: string) => antwoord(trx, k, 1, 'uitgevoerd'), true],
    [
      'geweigerd omdat het kenmerk al bekend is',
      async (trx: Transaction<Schema>, k: string) => antwoord(trx, k, 1, 'geweigerd', { reden: 'kenmerk bekend' }),
      true,
    ],
    ['geweigerd zonder reden', async (trx: Transaction<Schema>, k: string) => antwoord(trx, k, 1, 'geweigerd'), true],
    [
      'geweigerd om het rekeningnummer',
      async (trx: Transaction<Schema>, k: string) => antwoord(trx, k, 1, 'geweigerd', { reden: 'rekeningnummer' }),
      false,
    ],
    [
      'teruggeboekt',
      async (trx: Transaction<Schema>, k: string) => {
        await antwoord(trx, k, 1, 'uitgevoerd');
        await antwoord(trx, k, 2, 'teruggeboekt');
      },
      false,
    ],
    ['nooit aangeboden', () => Promise.resolve(), false],
  ])('zonder besluit moet een mens eerst nagaan: %s, %#', async (_naam, eerst, moet) => {
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await eerst(trx, kenmerk);
      await besluitWeg(trx, aanvraag);
      await stop(trx);
      await vergeleken(trx, kenmerk);
      expect((await fout(trx, () => hervat(trx))).includes('zonder besluit')).toBe(moet);
      await nagegaan(trx, kenmerk);
      expect(await fout(trx, () => hervat(trx))).toBe('');
    });
  });

  it.each([19_600, 12_000])(
    'na een nieuw besluit van %i vervangt een opdracht die nooit is aangeboden',
    async (bedrag) => {
      await metOpdracht(async (trx, kenmerk, aanvraag) => {
        expect(await fout(trx, () => vervang(trx, aanvraag, kenmerk))).toContain('alleen na een teruggave');
        await besluitOpnieuw(trx, aanvraag, bedrag);
        expect((await ziet(trx, kenmerk)).aanbieden).toBe(false);
        expect(await fout(trx, () => poging(trx, kenmerk))).toContain('zonder bekendgemaakt besluit');
        expect(await fout(trx, () => vervang(trx, aanvraag, null, { bedrag }))).toContain('een_per_aanvraag');
        await vervang(trx, aanvraag, kenmerk, { bedrag });
        expect((await ziet(trx, kenmerk)).vergelijken).toBeUndefined();
      });
    },
  );

  it('een aangeboden opdracht houdt haar bedrag en wordt door een nieuw besluit niet vervangen', async () => {
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await poging(trx, kenmerk);
      await besluitOpnieuw(trx, aanvraag, 12_000);
      expect(await fout(trx, () => vervang(trx, aanvraag, kenmerk, { bedrag: 12_000 }))).toContain('hetzelfde bedrag');
      await besluitOpnieuw(trx, aanvraag);
      expect(await fout(trx, () => vervang(trx, aanvraag, kenmerk))).toContain('alleen na een teruggave');
      // De database weet niet of het geld er al is: ze telt als een betaling zonder besluit.
      await stop(trx);
      await vergeleken(trx, kenmerk);
      expect(await fout(trx, () => hervat(trx))).toContain('zonder besluit');
    });
  });

  it('alleen de beheerrol legt stil, het betaalproces vergelijkt, en Inkomen gaat na en hervat; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ wie: string }>`
      select r.rolname || ' ' || t || ' ' || p as wie
      from pg_roles r, unnest(array['betaalstop', 'betaalvergelijking', 'betaling_nagegaan', 'betaalhervatting']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and not pg_has_role(r.oid, (select relowner from pg_class where oid = 'betaalstop'::regclass), 'member')
        and has_table_privilege(r.oid, t::regclass, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.wie)).toEqual([
      'betaler_vlietdorp betaalvergelijking INSERT',
      'inkomen_vlietdorp betaalhervatting INSERT',
      'inkomen_vlietdorp betaalhervatting SELECT',
      'inkomen_vlietdorp betaalstop SELECT',
      'inkomen_vlietdorp betaalvergelijking SELECT',
      'inkomen_vlietdorp betaling_nagegaan INSERT',
      'inkomen_vlietdorp betaling_nagegaan SELECT',
      'vernietiger_vlietdorp betaalvergelijking DELETE',
      'vernietiger_vlietdorp betaling_nagegaan DELETE',
    ]);
    await metOpdracht(async (trx, kenmerk) => {
      await stop(trx);
      await vergeleken(trx, kenmerk);
      const anders = { ...DOOR, stop: 'BS-1', rol: 'inkomensconsulent' };
      expect(await fout(trx, () => trx.insertInto('betaalhervatting').values(anders).execute())).toContain(
        'rol_geldig',
      );
      expect(
        await fout(trx, () =>
          trx
            .insertInto('betaling_nagegaan')
            .values({ ...anders, kenmerk })
            .execute(),
        ),
      ).toContain('rol_geldig');
    });
  });

  it('up mag twee keer; down weigert zodra er een stop was, en zet anders de vorige grenzen terug', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await sql`savepoint zonder`.execute(trx);
      await stop(trx);
      await m0105.up(trx);
      expect(await fout(trx, () => m0105.down(trx))).toContain('dat gaat niet weg');
      await sql`rollback to savepoint zonder`.execute(trx);
      await m0112.down(trx);
      await m0110.down(trx);
      await m0109.down(trx);
      await m0108.down(trx);
      await m0107.down(trx);
      await m0106.down(trx);
      await m0105.down(trx);
      await m0105.down(trx);
      await poging(trx, kenmerk);
      await m0105.up(trx);
      expect((await ziet(trx, kenmerk)).vergelijken).toBeNull();
    });
  });
});
