import { randomUUID } from 'node:crypto';
import { type Insertable, type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BESLOTEN_OP,
  maakInkomenLeeg,
  zetBijstandsaanvraagKlaar,
  zetInkomensbesluit,
  zetPartner,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0138 from './migraties/0138-partner-bij-bijstand.js';
import type { InkomensfeitTabel, Schema } from './schema.js';

// Migratie 0138 (R-098 en R-099 van inkomen; ADR-0056; V-I40): een partner bij een aanvraag. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
// Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

interface Stel {
  readonly nora: string;
  readonly sam: string;
  /** Nora vraagt aan met Sam als partner; daarna vraagt Sam aan met Nora als partner. */
  readonly vanNora: string;
  readonly vanSam: string;
}

const terug = (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

const metStel = (werk: (trx: Transaction<Schema>, stel: Stel) => Promise<void>) =>
  terug(async (trx) => {
    const eerste = await zetBijstandsaanvraagKlaar(trx, randomUUID());
    const nora = eerste.persoon;
    const sam = await zetPartner(trx, eerste.aanvraag);
    const { team } = eerste;
    const tweede = await zetBijstandsaanvraagKlaar(trx, randomUUID(), { team, persoon: sam, dag: '2027-06-14' });
    await zetPartner(trx, tweede.aanvraag, nora);
    await zetInkomensbesluit(trx, eerste.aanvraag);
    await zetInkomensbesluit(trx, tweede.aanvraag);
    await werk(trx, { nora, sam, vanNora: eerste.aanvraag, vanSam: tweede.aanvraag });
  });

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

const VERKLARING = {
  zaak: 'IA-proef-0114',
  domein: 'inkomen',
  categorie: '8.1',
  omschrijving: 'Synthetisch',
  bewaartermijn_jaren: 10 as number | null,
  bewaartermijn_weken: null as number | null,
  grondslag: 'Synthetisch',
  laatste_wijziging: '2027-06-10',
  vroegste_dag: '2037-06-10',
  aanleiding: 'termijn verstreken',
  akkoord_door: 'u-tessa',
  akkoord_op: '2037-06-11T09:00:00Z',
  vernietigd_op: '2037-06-12T09:00:00Z',
  systeem: 'proef',
  versie: 'proef',
  wijze: 'Synthetisch',
  aantal_documenten: 0,
};
const verklaar = (trx: Transaction<Schema>, zaak: string) =>
  trx
    .insertInto('vernietigingsverklaring')
    .values({ ...VERKLARING, zaak })
    .execute();

const VANAF = '2027-02-01';
const opent = (trx: Transaction<Schema>, persoon: string, partner: string | null, vanaf = VANAF) =>
  trx
    .insertInto('draagkrachtperiode')
    .values({ persoon, partner, vanaf, tot_en_met: `${Number(vanaf.slice(0, 4)) + 1}-01-31` })
    .execute();
const steltVast = (trx: Transaction<Schema>, persoon: string, aanvraag: string) =>
  trx
    .insertInto('draagkrachtvaststelling')
    .values({
      persoon,
      vanaf: VANAF,
      volgnummer: 1,
      bedrag: 10_586,
      reden: null,
      aanvraag,
      berekening: 1,
      actor: 'u-ines',
      tijdstip: BESLOTEN_OP,
    })
    .execute();
const verbruikt = (trx: Transaction<Schema>, persoon: string, aanvraag: string, bedrag: number) =>
  trx
    .insertInto('draagkrachtverbruik')
    .values({ persoon, vanaf: VANAF, aanvraag, besluit: 1, nummer: 0, bedrag, herkomst: null })
    .execute();

describe('migratie 0138: een partner bij een aanvraag', () => {
  it('hoogstens één partner per aanvraag, en nooit de aanvrager zelf', async () => {
    await terug(async (trx) => {
      const { aanvraag, persoon } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      expect(await fout(trx, () => zetPartner(trx, aanvraag, persoon))).toContain('de aanvrager zelf');
      await zetPartner(trx, aanvraag);
      expect(await fout(trx, () => zetPartner(trx, aanvraag))).toContain('inkomenspartner_pkey');
    });
  });

  it('een toestemming is ja of nee en komt nooit van de aanvrager; de partner legt niets anders vast', async () => {
    await terug(async (trx) => {
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const feit = (anders: Partial<Insertable<InkomensfeitTabel>>) => () =>
        trx
          .insertInto('inkomensfeit')
          .values({
            aanvraag,
            volgnummer: 9,
            soort: 'toestemming partner',
            bedrag: null,
            getoonde_grens: null,
            leefvorm: null,
            toestemming: 'ja',
            geldt_vanaf: '2027-02-10',
            bekend_op: '2027-02-10',
            vervangt: null,
            herkomst: 'partner',
            vastgelegd_door: 'p-sam',
            vastgelegd_op: '2027-02-10T09:15:00Z',
            ...anders,
          })
          .execute();
      for (const herkomst of ['partner', 'op papier', 'medewerker']) {
        expect(await fout(trx, feit({ herkomst })), herkomst).toBe('');
      }
      expect(await fout(trx, feit({ toestemming: 'nee' }))).toBe('');
      for (const anders of [
        { herkomst: 'inwoner' },
        { toestemming: null },
        { toestemming: 'misschien' },
        { bedrag: 1 },
      ]) {
        expect(await fout(trx, feit(anders)), JSON.stringify(anders)).toContain('waarde_geldig');
      }
      const inkomen = { soort: 'inkomen', bedrag: 1, geldt_vanaf: '2027-01-01' };
      expect(await fout(trx, feit({ ...inkomen, toestemming: null }))).toContain('herkomst_geldig');
      expect(await fout(trx, feit({ ...inkomen, herkomst: 'medewerker' }))).toContain('waarde_geldig');
    });
  });

  it('een periode van een stel overlapt geen periode van een van beiden, in welke rol ook (R-099)', async () => {
    await metStel(async (trx, { nora, sam }) => {
      await opent(trx, nora, sam);
      for (const [persoon, partner] of [
        [sam, null],
        [nora, null],
        [sam, nora],
      ] as const) {
        expect(await fout(trx, () => opent(trx, persoon, partner, '2027-06-01'))).toContain('overlapt een andere');
      }
      expect(await fout(trx, () => opent(trx, nora, nora, '2029-02-01'))).toContain('partner_is_een_ander');
      await opent(trx, sam, nora, '2028-02-01');
    });
  });

  it('beide aanvragen van het stel verbruiken dezelfde periode, en samen niet meer dan er is', async () => {
    await metStel(async (trx, { nora, sam, vanNora, vanSam }) => {
      await opent(trx, nora, sam);
      await steltVast(trx, nora, vanNora);
      await verbruikt(trx, nora, vanNora, 5_000);
      expect(await fout(trx, () => verbruikt(trx, nora, vanSam, 5_587))).toContain('minder draagkracht over');
      await verbruikt(trx, nora, vanSam, 5_586);
    });
  });

  it('een aanvraag alleen verbruikt niets van een periode samen, en andersom ook niet', async () => {
    await metStel(async (trx, { nora, sam, vanNora }) => {
      const { team } = await trx
        .selectFrom('inkomensaanvraag')
        .select('team')
        .where('id', '=', vanNora)
        .executeTakeFirstOrThrow();
      const alleen = await zetBijstandsaanvraagKlaar(trx, randomUUID(), { team, persoon: nora, dag: '2027-03-01' });
      await zetInkomensbesluit(trx, alleen.aanvraag);
      await sql`savepoint samen`.execute(trx);
      await opent(trx, nora, sam);
      await steltVast(trx, nora, vanNora);
      expect(await fout(trx, () => verbruikt(trx, nora, alleen.aanvraag, 1))).toContain('niet van de mensen');
      await sql`rollback to savepoint samen`.execute(trx);
      await opent(trx, nora, null);
      expect(await fout(trx, () => steltVast(trx, nora, vanNora))).toContain('niet van de mensen');
      await steltVast(trx, nora, alleen.aanvraag);
    });
  });

  it('R-073: het dossier van de een vernietigen laat het verbruik staan, en het laatste dossier neemt de periode mee', async () => {
    await metStel(async (trx, { nora, sam, vanNora, vanSam }) => {
      await opent(trx, nora, sam);
      await steltVast(trx, nora, vanNora);
      await verbruikt(trx, nora, vanNora, 5_000);
      await verbruikt(trx, nora, vanSam, 1_000);
      const perioden = async () =>
        (
          await trx
            .selectFrom('draagkrachtperiode')
            .select('verbruikt_door_vernietigde as door')
            .where('persoon', '=', nora)
            .execute()
        ).map((p) => p.door);
      const vernietig = async (aanvraag: string) => {
        await verklaar(trx, aanvraag);
        await sql`select draagkracht_zonder_dossier(${aanvraag})`.execute(trx);
      };
      await vernietig(vanNora);
      expect(await perioden()).toEqual([5_000]);
      await vernietig(vanSam);
      expect(await perioden()).toEqual([]);
    });
  });

  it('inkomen leest en voegt toe; de vernietiger verwijdert en ziet alleen wat ze nodig heeft', async () => {
    const { rows } = await sql<{ recht: string }>`
      select split_part(r, '_', 1) || ' ' || p as recht
      from unnest(array['inkomen_vlietdorp', 'vernietiger_vlietdorp', 'app_vlietdorp', 'teambeheer_vlietdorp']) r,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
      where has_table_privilege(r, 'inkomenspartner', p) order by split_part(r, '_', 1) collate "C", p collate "C"`.execute(
      db,
    );
    expect(rows.map((r) => r.recht)).toEqual(['inkomen INSERT', 'inkomen SELECT', 'vernietiger DELETE']);
  });

  it('terug kan alleen zonder partner, toestemming of bedrag voor een stel; daarna weer vooruit, ook twee keer', async () => {
    await metStel(async (trx) => {
      expect(await fout(trx, () => m0138.down(trx))).toContain('met een partner');
    });
    await terug(async (trx) => {
      await maakInkomenLeeg(trx);
      await m0138.down(trx);
      await m0138.up(trx);
      await m0138.up(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await zetPartner(trx, aanvraag);
    });
  });
});
