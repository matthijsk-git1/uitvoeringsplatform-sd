import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0129 from './migraties/0129-aanvraag-afwijzen.js';
import type { Schema } from './schema.js';

// Migratie 0129 (R-088 in docs/context/wmo-aanvraag/regels.md; ADR-0055): een concept is een toekenning of een afwijzing en nooit een mengsel, en de
// uitkomst van een beschikking is die uit de tekst. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `A-0129` bij `M-0129`. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await sql`insert into melding (id, meldingsdatum, status, team)
        values ('M-0129', '2027-01-11', 'in behandeling', 'standaard')`.execute(trx);
      await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
        values ('A-0129', 'M-0129', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
      await werk(trx);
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

const OP = '2027-02-15T10:00:00Z';
let volgnummer = 0;
const leg = (trx: Transaction<Schema>, nummer: number, anders: Record<string, unknown>) =>
  trx
    .insertInto('conceptbeschikking')
    .values({ aanvraag: 'A-0129', volgnummer: nummer, opgeslagen_door: 'C-15', opgeslagen_op: OP, ...anders })
    .execute();
const concept = (trx: Transaction<Schema>, anders: Record<string, unknown>) => leg(trx, (volgnummer += 1), anders);
const AFWIJZING = {
  uitkomst: 'afwijzing',
  afwijzingsgronden: ['eigen mogelijkheden'],
  gevraagd_op: [],
  opvang: false,
};

/** Een beschikking met deze uitkomst in de kolom en in de tekst. */
async function beschikking(trx: Transaction<Schema>, uitkomst: string | undefined, inhoud: object): Promise<unknown> {
  await leg(trx, 100, uitkomst === 'afwijzing' ? AFWIJZING : {});
  await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
    values ('A-0129', 100, 0, 'C-15', ${OP})`.execute(trx);
  return trx
    .insertInto('beschikking')
    .values({
      aanvraag: 'A-0129',
      volgnummer: 100,
      inhoud: JSON.stringify(inhoud),
      sjabloonversie: 'test',
      toets: 'nooit',
      dagtekening: '2027-02-15',
      bekendgemaakt_op: OP,
      vastgesteld_door: 'T-1',
      ...(uitkomst === undefined ? {} : { uitkomst }),
    })
    .execute();
}

describe('migratie 0129: een aanvraag voor de Wmo afwijzen', () => {
  it('een concept zonder uitkomst is een toekenning, zonder iets van een afwijzing', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => concept(trx, anders));
      expect(await fout({})).toBe('');
      expect(await fout({ ingangsdatum: '2027-03-01', omvang_volume: 3 })).toBe('');
      expect(await fout({ uitkomst: 'iets anders' })).toMatch(/past_bij_uitkomst/);
      for (const van of [
        { afwijzingsgronden: [] },
        { gevraagd: 'Een onderzoek' },
        { gevraagd_op: [] },
        { steunt_op_afwijkende_gegevens: false },
        { opvang: false },
      ]) {
        expect(await fout(van), Object.keys(van)[0]).toMatch(/past_bij_uitkomst/);
      }
    });
  });

  it('een afwijzing mag onvolledig zijn, met bekende gronden en zonder iets van een toekenning', async () => {
    await inTransactie(async (trx) => {
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => concept(trx, { ...AFWIJZING, ...anders }));
      expect(await fout({})).toBe('');
      expect(await fout({ afwijzingsgronden: [] })).toBe('');
      expect(await fout({ steunt_op_afwijkende_gegevens: true })).toBe('');
      expect(await fout({ afwijzingsgronden: ['andere gemeente'] })).toBe('');
      const nietMee = { afwijzingsgronden: ['werkt niet mee'], gevraagd: 'Een onderzoek' };
      expect(await fout({ ...nietMee, gevraagd_op: ['2027-02-09', '2027-02-12'] })).toBe('');
      for (const [wat, van] of Object.entries({
        'onbekende grond': { afwijzingsgronden: ['algemene voorziening'] },
        'zonder lijst': { afwijzingsgronden: null },
        'zonder dagen': { gevraagd_op: null },
        'zonder opvang': { opvang: null },
        'andere gemeente bij opvang': { afwijzingsgronden: ['andere gemeente'], opvang: true },
        'gevraagd bij een andere grond': { gevraagd: 'Een onderzoek' },
        'een dag bij een andere grond': { gevraagd_op: ['2027-02-09'] },
        ingangsdatum: { ingangsdatum: '2027-03-01' },
        omvang: { omvang_volume: 3 },
      })) {
        expect(await fout(van), wat).toMatch(/past_bij_uitkomst/);
      }
    });
  });

  it('de uitkomst van een beschikking is die uit de tekst; een oude tekst zonder uitkomst is een toekenning', async () => {
    await inTransactie(async (trx) => {
      const fout = (uitkomst: string | undefined, inhoud: object) =>
        foutVan(trx, () => beschikking(trx, uitkomst, inhoud));
      expect(await fout(undefined, { synthetisch: true })).toBe('');
      expect(await fout('toekenning', { uitkomst: 'toekenning in natura' })).toBe('');
      expect(await fout('afwijzing', { uitkomst: 'afwijzing' })).toBe('');
      expect(await fout(undefined, { uitkomst: 'afwijzing' })).toMatch(/uitkomst_als_in_de_tekst/);
      expect(await fout('afwijzing', { uitkomst: 'toekenning in natura' })).toMatch(/uitkomst_als_in_de_tekst/);
      expect(await fout('afwijzing', {})).toMatch(/uitkomst_als_in_de_tekst/);
      expect(await fout('anders', {})).toMatch(/uitkomst_als_in_de_tekst/);
    });
  });

  it('de vernietiger leest de uitkomst en niet de inhoud of de gronden', async () => {
    const { rows } = await sql<{ mag: boolean }>`
      select has_column_privilege('vernietiger_vlietdorp', t, k, 'SELECT') as mag
      from (values ('beschikking', 'uitkomst'), ('beschikking', 'inhoud'), ('conceptbeschikking', 'afwijzingsgronden'),
        ('conceptbeschikking', 'uitkomst')) x(t, k)`.execute(db);
    expect(rows.map((r) => r.mag)).toEqual([true, false, false, false]);
  });

  it('up en down mogen twee keer; down weigert zolang er een afwijzing is', async () => {
    await inTransactie(async (trx) => {
      // Wat andere tests in deze database achterlieten, kan van een uitkomst zijn die 0129 nog niet kende.
      await sql`truncate conceptbeschikking cascade`.execute(trx);
      await m0129.up(trx);
      await concept(trx, AFWIJZING);
      expect(await foutVan(trx, () => m0129.down(trx))).toContain('er is een afwijzing');
      await sql`truncate conceptbeschikking cascade`.execute(trx);
      await m0129.down(trx);
      await m0129.down(trx);
      await concept(trx, {});
      await m0129.up(trx);
      const rijen = await trx.selectFrom('conceptbeschikking').select(['uitkomst', 'afwijzingsgronden']).execute();
      expect(rijen).toEqual([{ uitkomst: 'toekenning', afwijzingsgronden: null }]);
    });
  });
});
