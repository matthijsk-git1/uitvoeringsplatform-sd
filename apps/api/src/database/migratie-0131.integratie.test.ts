import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0131 from './migraties/0131-jeugdaanvraag-afwijzen.js';
import type { Schema } from './schema.js';

// Migratie 0131 (R-093 in docs/context/jeugd/regels.md; ADR-0055): een concept is een toekenning of een afwijzing en nooit een mengsel, en de gemeente
// heeft een artikel uit haar verordening of niets. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag jeugdhulp `JA-0131`. */
async function inTransactie(werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetJeugdaanvraagKlaar(trx, '0131');
      await werk(trx, 'JA-0131');
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const concept = (trx: Transaction<Schema>, aanvraag: string, anders: Record<string, unknown>) =>
  trx
    .insertInto('jeugdbesluitconcept')
    .values({ aanvraag, versie: 1, actor: 'u-0131', tijdstip: '2027-02-15T10:00:00Z', ...anders })
    .execute();
const AFWIJZING = { uitkomst: 'afwijzing', afwijzingsgronden: ['eigen mogelijkheden'], gevraagd_op: [] };

describe('migratie 0131: een aanvraag jeugdhulp afwijzen', () => {
  it('een concept zonder uitkomst is een toekenning, zonder iets van een afwijzing', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => concept(trx, aanvraag, anders));
      expect(await fout({})).toBe('');
      expect(await fout({ ingangsdatum: '2027-03-01', omvang_volume: 3 })).toBe('');
      expect(await fout({ uitkomst: 'iets anders' })).toMatch(/past_bij_uitkomst/);
      for (const van of [
        { afwijzingsgronden: [] },
        { gevraagd: 'Een gesprek' },
        { gevraagd_op: [] },
        { steunt_op_afwijkende_gegevens: false },
      ]) {
        expect(await fout(van), Object.keys(van)[0]).toMatch(/past_bij_uitkomst/);
      }
    });
  });

  it('een afwijzing mag onvolledig zijn, met bekende gronden en zonder iets van een toekenning', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const fout = (anders: Record<string, unknown>) =>
        foutVan(trx, () => concept(trx, aanvraag, { ...AFWIJZING, ...anders }));
      expect(await fout({})).toBe('');
      expect(await fout({ afwijzingsgronden: [], steunt_op_afwijkende_gegevens: true })).toBe('');
      const nietMee = { afwijzingsgronden: ['werkt niet mee'], gevraagd: 'Een gesprek' };
      expect(await fout({ ...nietMee, gevraagd_op: ['2027-02-09', '2027-02-12'] })).toBe('');
      for (const [wat, van] of Object.entries({
        'onbekende grond': { afwijzingsgronden: ['algemene voorziening'] },
        'zonder lijst': { afwijzingsgronden: null },
        'zonder dagen': { gevraagd_op: null },
        'gevraagd bij een andere grond': { gevraagd: 'Een gesprek' },
        'een dag bij een andere grond': { gevraagd_op: ['2027-02-09'] },
        ingangsdatum: { ingangsdatum: '2027-03-01' },
        omvang: { omvang_volume: 3 },
        'reden niet via berichtenverkeer': { reden_niet_via_berichtenverkeer: 'Veiligheid' },
        telefoon: { telefoon_ouder: '0612345678' },
      })) {
        expect(await fout(van), wat).toMatch(/past_bij_uitkomst/);
      }
    });
  });

  it('het artikel uit de verordening is een tekst of er is geen, en de geschiedenis kent het', async () => {
    await inTransactie(async (trx) => {
      const zet = (artikel: string | null) =>
        trx.updateTable('gemeente_instelling').set({ jeugd_verordening_artikel: artikel }).execute();
      expect(await foutVan(trx, () => zet(' '))).toMatch(/artikel_gevuld/);
      expect(await foutVan(trx, () => zet('x'.repeat(301)))).toMatch(/artikel_gevuld/);
      await zet(null);
      await zet('Verordening 0131 (synthetisch), art. 5');
      const { rows } = await sql<{ nieuw: string }>`select nieuw ->> 'jeugd_verordening_artikel' as nieuw
        from inrichting_geschiedenis where tabel = 'gemeente_instelling' order by id desc limit 1`.execute(trx);
      expect(rows).toEqual([{ nieuw: 'Verordening 0131 (synthetisch), art. 5' }]);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er een afwijzing is', async () => {
    await inTransactie(async (trx, aanvraag) => {
      // Ook wat andere tests in deze database achterlieten, zoals een uitkomst van later.
      await sql`truncate jeugdbesluitconcept cascade`.execute(trx);
      await m0131.up(trx);
      await concept(trx, aanvraag, AFWIJZING);
      expect(await foutVan(trx, () => m0131.down(trx))).toContain('er is een afwijzing');
      await sql`truncate jeugdbesluitconcept cascade`.execute(trx);
      await m0131.down(trx);
      await m0131.down(trx);
      await concept(trx, aanvraag, {});
      await m0131.up(trx);
      const rijen = await trx.selectFrom('jeugdbesluitconcept').select(['uitkomst', 'afwijzingsgronden']).execute();
      expect(rijen).toEqual([{ uitkomst: 'toekenning', afwijzingsgronden: null }]);
    });
  });
});
