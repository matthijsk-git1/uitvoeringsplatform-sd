import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0098 from './migraties/0098-inkomen-draagkracht.js';
import type { Schema } from './schema.js';

// Migratie 0098 (R-065 van inkomen; ADR-0048): draagkracht per periode. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

interface Inwoner {
  readonly persoon: string;
  /** Twee aanvragen, elk met een besluit om af te wijzen. */
  readonly aanvragen: readonly [string, string];
}

const TIJDSTIP = '2027-02-22T10:00:00Z';

/** Een aanvraag met een berekening en een vastgestelde afwijzing. */
async function zetBesluit(trx: Transaction<Schema>, aanvraag: string): Promise<void> {
  const vast = { aanvraag, actor: 'u-ivo', tijdstip: TIJDSTIP };
  await trx
    .insertInto('inkomensbeoordeling')
    .values({
      ...vast,
      versie: 1,
      kosten_toelichting: '',
      noodzaak_toelichting: '',
      omstandigheden_toelichting: '',
      uitzondering_toelichting: '',
    })
    .execute();
  await trx
    .insertInto('inkomensberekening')
    .values({
      ...vast,
      volgnummer: 1,
      regels: '2027-01-01, uitgave 1',
      eerdere_kosten: null,
      eerdere_kosten_herkomst: null,
      uit_vermogen: 0,
      vrijgesteld_inkomen_tienduizendsten: 0,
      inkomen_daarboven_tienduizendsten: 0,
      uit_inkomen_voor_afronden: '37404',
      uit_inkomen: 37_404,
      draagkracht: 37_404,
      draagkracht_nog_over: 37_404,
      zelf_te_dragen: 10_500,
      bijstand: 0,
      drempel: 'niet toegepast',
      drempelbedrag: null,
    })
    .execute();
  const versie = { ...vast, volgnummer: 1, versie: 1 };
  await trx
    .insertInto('inkomensbesluitconcept')
    .values({
      ...versie,
      soort: 'afwijzing',
      bedrag: null,
      grond: 'draagkracht',
      beoordeling: 1,
      berekening: 1,
      feit: 3,
      weigert_om_drempel: null,
      afwijking_reden: null,
      motivering: 'Synthetisch',
    })
    .execute();
  await trx
    .insertInto('inkomensaanbieding')
    .values({ ...versie, functie: 'Synthetisch', mandaatbesluit: 'Synthetisch' })
    .execute();
  await trx
    .insertInto('inkomensbesluit')
    .values({
      aanvraag,
      volgnummer: 1,
      vorig: null,
      versie: 1,
      soort: 'afwijzing',
      bedrag: null,
      // Een nummer dat de reeks niet geeft.
      kenmerk: `B-1999-${String(Math.trunc(Math.random() * 1e12)).padStart(12, '0')}`,
      dagtekening: '2027-02-22',
      tekst: '{}',
      vastgesteld_door: 'u-ines',
      vastgesteld_op: TIJDSTIP,
      programmaversie: 'proef',
      rol: 'inkomensbesluitvormer',
    })
    .execute();
}

const inTransactie = async (
  werk: (trx: Transaction<Schema>, nora: Inwoner) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag, team, persoon } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      const volgende = await zetBijstandsaanvraagKlaar(trx, randomUUID(), { team, persoon, dag: '2027-06-14' });
      await zetBesluit(trx, aanvraag);
      await zetBesluit(trx, volgende.aanvraag);
      await werk(trx, { persoon, aanvragen: [aanvraag, volgende.aanvraag] });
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

const PERIODE = { vanaf: '2027-02-01', tot_en_met: '2028-01-31' };
const opent = (trx: Transaction<Schema>, { persoon }: Inwoner, periode = PERIODE) =>
  trx
    .insertInto('draagkrachtperiode')
    .values({ persoon, ...periode })
    .execute();
const steltVast = (
  trx: Transaction<Schema>,
  { persoon, aanvragen }: Inwoner,
  volgnummer: number,
  bedrag: number,
  anders: object = {},
) =>
  trx
    .insertInto('draagkrachtvaststelling')
    .values({
      persoon,
      vanaf: PERIODE.vanaf,
      volgnummer,
      bedrag,
      reden: volgnummer === 1 ? null : 'Synthetisch',
      aanvraag: aanvragen[0],
      berekening: 1,
      actor: 'u-ines',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();
const verbruikt = (trx: Transaction<Schema>, { persoon, aanvragen }: Inwoner, bedrag: number, anders: object = {}) =>
  trx
    .insertInto('draagkrachtverbruik')
    .values({
      persoon,
      vanaf: PERIODE.vanaf,
      aanvraag: aanvragen[0],
      besluit: 1,
      nummer: 0,
      bedrag,
      herkomst: null,
      ...anders,
    })
    .execute();

describe('migratie 0098: draagkracht per periode', () => {
  it('twee perioden van dezelfde inwoner overlappen niet, en een periode bestaat uit hele maanden', async () => {
    await inTransactie(async (trx, nora) => {
      await opent(trx, nora);
      for (const periode of [
        { vanaf: '2027-01-01', tot_en_met: '2027-02-28' },
        { vanaf: '2028-01-01', tot_en_met: '2028-12-31' },
        { vanaf: '2027-06-01', tot_en_met: '2027-06-30' },
      ]) {
        expect(await fout(trx, () => opent(trx, nora, periode))).toContain('overlapt een andere');
      }
      expect(await fout(trx, () => opent(trx, nora, { vanaf: '2028-02-01', tot_en_met: '2029-01-30' }))).toContain(
        'hele_maanden',
      );
      await opent(trx, nora, { vanaf: '2028-02-01', tot_en_met: '2029-01-31' });
    });
  });

  it('de draagkracht gaat binnen een periode alleen omlaag, met een reden', async () => {
    await inTransactie(async (trx, nora) => {
      await opent(trx, nora);
      await steltVast(trx, nora, 1, 37_404);
      expect(await fout(trx, () => steltVast(trx, nora, 2, 37_404))).toContain('alleen omlaag');
      expect(await fout(trx, () => steltVast(trx, nora, 3, 100))).toContain('alleen omlaag');
      expect(await fout(trx, () => steltVast(trx, nora, 2, 100, { reden: null }))).toContain('reden_geldig');
      await steltVast(trx, nora, 2, 12_000);
    });
  });

  it('een besluit verbruikt nooit meer dan er over is; andere kosten tellen mee en noemen hun herkomst', async () => {
    await inTransactie(async (trx, nora) => {
      const [, tweede] = nora.aanvragen;
      await opent(trx, nora);
      expect(await fout(trx, () => verbruikt(trx, nora, 0))).toContain('minder draagkracht over');
      await steltVast(trx, nora, 1, 37_404);
      expect(await fout(trx, () => verbruikt(trx, nora, 37_405))).toContain('minder draagkracht over');
      await verbruikt(trx, nora, 10_500);
      expect(await fout(trx, () => verbruikt(trx, nora, 5_000, { aanvraag: tweede, nummer: 1 }))).toContain(
        'herkomst_geldig',
      );
      await verbruikt(trx, nora, 5_000, { aanvraag: tweede, nummer: 1, herkomst: 'Synthetisch' });
      expect(await fout(trx, () => verbruikt(trx, nora, 21_905, { aanvraag: tweede }))).toContain(
        'minder draagkracht over',
      );
      await verbruikt(trx, nora, 21_904, { aanvraag: tweede });
    });
  });

  it('een aanvraag van een andere inwoner verbruikt niets van deze', async () => {
    await inTransactie(async (trx, nora) => {
      await opent(trx, nora);
      await steltVast(trx, nora, 1, 37_404);
      const ander = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await zetBesluit(trx, ander.aanvraag);
      expect(await fout(trx, () => verbruikt(trx, nora, 100, { aanvraag: ander.aanvraag }))).toContain(
        'van_de_inwoner',
      );
      expect(await fout(trx, () => steltVast(trx, nora, 2, 100, { aanvraag: ander.aanvraag }))).toContain(
        'van_de_inwoner',
      );
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; de vernietiger ziet alleen welke inwoner het is', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r.rolname || ' ' || t || ' ' || p as recht
      from pg_roles r,
        unnest(array['draagkrachtperiode', 'draagkrachtvaststelling', 'draagkrachtverbruik', 'inkomensberekening_draagkracht']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and (has_table_privilege(r.rolname, t, p)
          or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r.rolname, t, p)))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen_vlietdorp draagkrachtperiode INSERT',
      'inkomen_vlietdorp draagkrachtperiode SELECT',
      'inkomen_vlietdorp draagkrachtvaststelling INSERT',
      'inkomen_vlietdorp draagkrachtvaststelling SELECT',
      'inkomen_vlietdorp draagkrachtverbruik INSERT',
      'inkomen_vlietdorp draagkrachtverbruik SELECT',
      'inkomen_vlietdorp inkomensberekening_draagkracht INSERT',
      'inkomen_vlietdorp inkomensberekening_draagkracht SELECT',
      'vernietiger_vlietdorp draagkrachtperiode SELECT',
    ]);
    expect(
      (
        await sql<{ mag: boolean }>`
          select has_column_privilege('vernietiger_vlietdorp', 'draagkrachtperiode', 'vanaf', 'SELECT') as mag`.execute(
          db,
        )
      ).rows,
    ).toEqual([{ mag: false }]);
  });

  it('up mag twee keer; down weigert zolang er draagkracht is vastgesteld', async () => {
    await inTransactie(async (trx, nora) => {
      await opent(trx, nora);
      await m0098.up(trx);
      expect(await fout(trx, () => m0098.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate draagkrachtperiode cascade`.execute(trx);
      await m0098.down(trx);
      await m0098.down(trx);
      await m0098.up(trx);
      await opent(trx, nora);
    }, maakInkomenLeeg);
  });
});
