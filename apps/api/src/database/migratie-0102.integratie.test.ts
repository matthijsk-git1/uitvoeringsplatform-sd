import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBijstandsaanvraagKlaar, zetToekenningBekend } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0102 from './migraties/0102-betaalpoging.js';
import * as m0103 from './migraties/0103-betaler.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import type { Schema } from './schema.js';

// Migratie 0102 (R-069 van inkomen; ADR-0049): een betaalopdracht aanbieden, en wat het financiële systeem antwoordt. Als beheerrol in een transactie die
// altijd teruggaat (LES-0011). Synthetische ID's, en een rekeningnummer uit de documentatie van IBAN.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const EERSTE = 'NL91ABNA0417164300';
const TWEEDE = 'NL20INGB0001234567';
const WOENSDAG = '2027-03-03T10:00:00Z';
const DONDERDAG = '2027-03-04T10:00:00Z';

/** Een vrijgegeven opdracht. */
const metOpdracht = async (
  werk: (trx: Transaction<Schema>, kenmerk: string, aanvraag: string) => Promise<void>,
  opties: { readonly leeg?: boolean; readonly vrijgegeven?: boolean } = {},
) =>
  expect(
    db.transaction().execute(async (trx) => {
      if (opties.leeg === true) await maakInkomenLeeg(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const kenmerk = randomUUID().replaceAll('-', '');
      await legRekeningVast(trx, aanvraag, 1, EERSTE);
      await zetToekenningBekend(trx, aanvraag);
      await trx
        .insertInto('betaalopdracht')
        .values({
          kenmerk,
          aanvraag,
          besluit: 1,
          bedrag: 19_600,
          naam: 'Nora Synthetisch',
          actor: 'u-ines',
          klaargezet_op: WOENSDAG,
        })
        .execute();
      await rekening(trx, kenmerk, 1, EERSTE);
      if (opties.vrijgegeven !== false) {
        await trx
          .insertInto('betaalvrijgave')
          .values({ kenmerk, rekening: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: WOENSDAG })
          .execute();
      }
      await werk(trx, kenmerk, aanvraag);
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

const legRekeningVast = (trx: Transaction<Schema>, aanvraag: string, volgnummer: number, rekeningnummer: string) =>
  trx
    .insertInto('inkomensrekening')
    .values({
      aanvraag,
      volgnummer,
      rekeningnummer,
      herkomst: 'inwoner',
      vastgelegd_door: 'p-nora',
      vastgelegd_op: WOENSDAG,
    })
    .execute();
const rekening = (trx: Transaction<Schema>, kenmerk: string, volgnummer: number, rekeningnummer: string) =>
  trx
    .insertInto('betaalrekening')
    .values({ kenmerk, volgnummer, rekeningnummer, actor: 'u-iris', tijdstip: WOENSDAG })
    .execute();
const poging = (trx: Transaction<Schema>, kenmerk: string, nummer: number, tijdstip = WOENSDAG) =>
  trx.insertInto('betaalpoging').values({ kenmerk, nummer, rekening: 1, tijdstip }).execute();
const antwoord = (
  trx: Transaction<Schema>,
  kenmerk: string,
  volgnummer: number,
  soort: string,
  anders: { readonly poging?: number | null; readonly reden?: string } = {},
) =>
  trx
    .insertInto('betaalantwoord')
    .values({ kenmerk, volgnummer, soort, poging: null, reden: null, ontvangen_op: WOENSDAG, ...anders })
    .execute();
const beslissing = (trx: Transaction<Schema>, kenmerk: string, nummer: number, anders: object = {}) =>
  trx
    .insertInto('betaalbeslissing')
    .values({
      kenmerk,
      poging: nummer,
      actor: 'u-udo',
      rol: 'uitkeringsadministrateur',
      tijdstip: DONDERDAG,
      ...anders,
    })
    .execute();

describe('migratie 0102: een betaalopdracht aanbieden', () => {
  it('vraagt een vrijgave, en legt daarna het rekeningnummer vast', async () => {
    await metOpdracht(
      async (trx, kenmerk) => {
        expect(await fout(trx, () => poging(trx, kenmerk, 1))).toContain('betaalpoging_vrijgegeven');
      },
      { vrijgegeven: false },
    );
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await legRekeningVast(trx, aanvraag, 2, TWEEDE);
      await sql`savepoint nieuw_nummer`.execute(trx);
      await rekening(trx, kenmerk, 2, TWEEDE);
      expect(await fout(trx, () => poging(trx, kenmerk, 1))).toContain('nieuwer rekeningnummer');
      await sql`rollback to savepoint nieuw_nummer`.execute(trx);
      expect(await fout(trx, () => poging(trx, kenmerk, 2))).toContain('sluit aan op de vorige');
      await poging(trx, kenmerk, 1);
      expect(await fout(trx, () => rekening(trx, kenmerk, 2, TWEEDE))).toContain('ligt het rekeningnummer vast');
    });
  });

  it('kan niet als het besluit er na een herstel niet meer is', async () => {
    await metOpdracht(async (trx, kenmerk, aanvraag) => {
      await trx.deleteFrom('inkomensbekendmaking').where('aanvraag', '=', aanvraag).execute();
      expect(await fout(trx, () => poging(trx, kenmerk, 1))).toContain('niets om te betalen');
    });
  });

  it('V-I9 en V-I20: een tweede poging alleen als het systeem de eerste niet kent en een mens een dag later beslist', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await poging(trx, kenmerk, 1);
      expect(await fout(trx, () => poging(trx, kenmerk, 2))).toContain('een beslissing van een mens');
      expect(await fout(trx, () => beslissing(trx, kenmerk, 1))).toContain('de laatste poging niet kent');
      await antwoord(trx, kenmerk, 1, 'niet bekend', { poging: 1 });
      expect(await fout(trx, () => poging(trx, kenmerk, 2))).toContain('een beslissing van een mens');
      expect(await fout(trx, () => beslissing(trx, kenmerk, 1, { tijdstip: '2027-03-03T22:30:00Z' }))).toContain(
        'een dag na de poging',
      );
      // Half twaalf 's avonds in Londen is in Nederland al de volgende dag.
      expect(await fout(trx, () => beslissing(trx, kenmerk, 1, { tijdstip: '2027-03-03T23:30:00Z' }))).toBe('');
      expect(await fout(trx, () => beslissing(trx, kenmerk, 1, { rol: 'inkomensconsulent' }))).toContain(
        'betaalbeslissing_rol_geldig',
      );
      for (const actor of ['u-ivo', 'u-ines']) {
        expect(await fout(trx, () => beslissing(trx, kenmerk, 1, { actor }))).toContain(
          'beslist niet over het betalen',
        );
      }
      await beslissing(trx, kenmerk, 1);
      expect(await fout(trx, () => beslissing(trx, kenmerk, 1))).toContain('betaalbeslissing_pkey');
      await poging(trx, kenmerk, 2, DONDERDAG);
      expect(await fout(trx, () => poging(trx, kenmerk, 3, DONDERDAG))).toContain('een beslissing van een mens');
      // De beslissing hoorde bij poging 1.
      expect(await fout(trx, () => beslissing(trx, kenmerk, 2))).toContain('de laatste poging niet kent');
    });
  });

  it('kent het systeem de opdracht, dan is er geen nieuwe poging en geen beslissing meer', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await poging(trx, kenmerk, 1);
      await antwoord(trx, kenmerk, 1, 'niet bekend', { poging: 1 });
      await sql`savepoint beslist`.execute(trx);
      await beslissing(trx, kenmerk, 1);
      await antwoord(trx, kenmerk, 2, 'aangenomen');
      expect(await fout(trx, () => poging(trx, kenmerk, 2, DONDERDAG))).toContain('kent deze opdracht al');
      await sql`rollback to savepoint beslist`.execute(trx);
      await antwoord(trx, kenmerk, 2, 'aangenomen');
      expect(await fout(trx, () => beslissing(trx, kenmerk, 1))).toContain('de laatste poging niet kent');
    });
    // Ook vóór de eerste poging, na een herstel.
    await metOpdracht(async (trx, kenmerk) => {
      await antwoord(trx, kenmerk, 1, 'aangenomen');
      expect(await fout(trx, () => poging(trx, kenmerk, 1))).toContain('kent deze opdracht al');
    });
  });

  it.each([
    [[], ['aangenomen', 'uitgevoerd', 'geweigerd']],
    [['aangenomen'], ['uitgevoerd', 'geweigerd']],
    [['uitgevoerd'], ['teruggeboekt']],
    [['geweigerd'], []],
    [['uitgevoerd', 'teruggeboekt'], []],
  ])('na %j kan alleen %j komen', async (eerder, mag) => {
    await metOpdracht(async (trx, kenmerk) => {
      await poging(trx, kenmerk, 1);
      for (const [i, soort] of eerder.entries()) await antwoord(trx, kenmerk, i + 1, soort);
      const volgend = eerder.length + 1;
      const gelukt: string[] = [];
      for (const soort of ['aangenomen', 'uitgevoerd', 'geweigerd', 'teruggeboekt']) {
        if ((await fout(trx, () => antwoord(trx, kenmerk, volgend, soort))) === '') gelukt.push(soort);
      }
      expect(gelukt).toEqual(mag);
      const nietBekend = await fout(trx, () => antwoord(trx, kenmerk, volgend, 'niet bekend', { poging: 1 }));
      expect(nietBekend === '').toBe(eerder.length === 0);
      expect(await fout(trx, () => antwoord(trx, kenmerk, volgend + 1, 'aangenomen'))).toContain(
        'sluit aan op het vorige',
      );
    });
  });

  it('een reden hoort alleen bij een weigering, uit een vaste lijst', async () => {
    await metOpdracht(async (trx, kenmerk) => {
      await poging(trx, kenmerk, 1);
      const met = (soort: string, reden: string) =>
        fout(trx, () => antwoord(trx, kenmerk, 1, soort, { poging: 1, reden }));
      expect(await met('geweigerd', 'rekeningnummer')).toBe('');
      expect(await met('geweigerd', 'kenmerk bekend')).toBe('');
      expect(await met('geweigerd', 'NL91ABNA0417164300 bestaat niet')).toContain('betaalantwoord_reden_geldig');
      expect(await met('aangenomen', 'anders')).toContain('betaalantwoord_reden_geldig');
      expect(await fout(trx, () => antwoord(trx, kenmerk, 1, 'niet bekend'))).toContain(
        'hoort één keer bij de laatste',
      );
    });
  });

  it('de rol van Inkomen leest alles en voegt alleen een beslissing toe, het betaalproces de rest; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ wie: string }>`
      select r.rolname || ' ' || t || ' ' || p as wie
      from pg_roles r, unnest(array['betaalantwoord', 'betaalbeslissing', 'betaalpoging']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and not pg_has_role(r.oid, (select relowner from pg_class where oid = 'betaalpoging'::regclass), 'member')
        and has_table_privilege(r.oid, t::regclass, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.wie)).toEqual([
      // Het betaalproces, vanaf migratie 0103.
      'betaler_vlietdorp betaalantwoord INSERT',
      'betaler_vlietdorp betaalpoging INSERT',
      'inkomen_vlietdorp betaalantwoord SELECT',
      'inkomen_vlietdorp betaalbeslissing INSERT',
      'inkomen_vlietdorp betaalbeslissing SELECT',
      'inkomen_vlietdorp betaalpoging SELECT',
      'vernietiger_vlietdorp betaalantwoord DELETE',
      'vernietiger_vlietdorp betaalbeslissing DELETE',
      'vernietiger_vlietdorp betaalpoging DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een poging of antwoord is', async () => {
    await metOpdracht(
      async (trx, kenmerk) => {
        await sql`savepoint leeg`.execute(trx);
        await poging(trx, kenmerk, 1);
        await m0102.up(trx);
        expect(
          await fout(trx, async () => {
            await m0112.down(trx);
            await m0110.down(trx);
            await m0109.down(trx);
            await m0108.down(trx);
            await m0107.down(trx);
            await m0106.down(trx);
            await m0105.down(trx);
            await m0103.down(trx);
            await m0102.down(trx);
          }),
        ).toContain('het betaaljournaal gaat niet weg');
        await sql`rollback to savepoint leeg`.execute(trx);
        await m0112.down(trx);
        await m0110.down(trx);
        await m0109.down(trx);
        await m0108.down(trx);
        await m0107.down(trx);
        await m0106.down(trx);
        await m0105.down(trx);
        await m0103.down(trx);
        await m0102.down(trx);
        await m0102.down(trx);
        await m0102.up(trx);
        await poging(trx, kenmerk, 1);
      },
      { leeg: true },
    );
  });
});
