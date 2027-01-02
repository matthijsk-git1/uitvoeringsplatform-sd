import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0138 from './migraties/0138-jeugd-verzoek-van-een-aanbieder.js';
import type { Schema } from './schema.js';

// Migratie 0138 (R-110 tot en met R-114 in docs/context/jeugd/regels.md; ADR-0058): een ontvangen verzoek, een zaak zonder aanvrager, het gezag bij
// zo'n zaak en het retourbericht: wat de database zelf afdwingt en wat elke rol mag. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met de aanvraag `JA-0138` van `ouder-0138`, en `VA-0138`: een zaak uit een verwijzing voor hetzelfde kind. */
async function inTransactie(werk: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetJeugdaanvraagKlaar(trx, '0138', { bsnKind: '999990019', bsnOuder: '999990020' });
      await verwijzing(trx, 'VA-0138');
      await betrokken(trx, 'VA-0138', 'jeugdige', 'kind-0138');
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

const OP = '2027-02-10T09:00:00Z';
const verwijzing = (trx: Transaction<Schema>, id: string, anders: object = {}) =>
  trx
    .insertInto('jeugdaanvraag')
    .values({
      id,
      team: 'jeugd-0138',
      weg: 'verwijzing',
      ontvangen_op: OP,
      datum_van_ontvangst: '2027-02-10',
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: null,
      instemming_portaal_op: null,
      ...anders,
    })
    .execute();
const betrokken = (trx: Transaction<Schema>, aanvraag: string, rol: string, persoon: string) =>
  trx
    .insertInto('jeugdbetrokkenheid')
    .values({ aanvraag, rol, persoon, koppelgrond: 'bsn', koppelherkomst: 'h-0138' })
    .execute();
const ontvangen = (trx: Transaction<Schema>, id: string, anders: object = {}) =>
  trx
    .insertInto('jeugdontvangenbericht')
    .values({
      id,
      soort: 'JW315',
      afzender: '98765432',
      identificatie: id.slice(0, 12),
      dagtekening: '2027-02-10',
      inhoud: '<synthetisch/>',
      uitkomst: 'goedgekeurd',
      retourcodes: [],
      ontvangen_op: OP,
      ...anders,
    })
    .execute();
const gezagsvraag = (trx: Transaction<Schema>, id: string, anders: object = {}) =>
  trx
    .insertInto('jeugdgezagsvraag')
    .values({
      id,
      aanvraag: 'VA-0138',
      handeling: 'gezag opvragen',
      bron: 'nagebootst',
      antwoord: 'gezamenlijk ouderlijk gezag',
      in_onderzoek: false,
      uitkomst: 'vastgesteld',
      tijdstip: OP,
      ...anders,
    })
    .execute();
const retour = (trx: Transaction<Schema>, id: string, anders: object = {}) =>
  trx
    .insertInto('jeugduitgaandbericht')
    .values({
      id,
      ontvangen: 'OB-1',
      identificatie: id,
      dagtekening: '2027-02-10',
      aanleiding: 'bericht ontvangen',
      inhoud: '<retour/>',
      gemaakt_op: OP,
      ...anders,
    })
    .execute();

describe('migratie 0138', () => {
  it('een zaak uit een verwijzing heeft geen hulpvraag en geen aanvrager; een aanvraag uit het portaal wel een hulpvraag', async () => {
    await inTransactie(async (trx) => {
      expect(await foutVan(trx, () => verwijzing(trx, 'VA-2', { hulpvraag: 'Toch een' }))).toMatch(/past_bij_weg/);
      expect(await foutVan(trx, () => verwijzing(trx, 'VA-2', { weg: 'portaal' }))).toMatch(/past_bij_weg/);
      expect(await foutVan(trx, () => verwijzing(trx, 'VA-2', { weg: 'telefoon' }))).toMatch(/weg_geldig/);
      expect(await foutVan(trx, () => verwijzing(trx, 'VA-2', { voorziening: 'jeugdhulp-overig' }))).toBe('');
      expect(
        await foutVan(trx, () =>
          verwijzing(trx, 'VA-2', { weg: 'portaal', hulpvraag: 'Ja', voorziening: 'jeugdhulp-overig' }),
        ),
      ).toMatch(/past_bij_weg/);
      expect(await foutVan(trx, () => betrokken(trx, 'VA-0138', 'aanvrager', 'ouder-0138'))).toContain(
        'heeft geen aanvrager',
      );
    });
  });

  it('hetzelfde bericht staat er één keer, een afkeuring heeft een code, en een verzoek heeft een zaak of een reden', async () => {
    await inTransactie(async (trx) => {
      await trx
        .insertInto('aanbieder')
        .values({ id: 'aanb-0138', naam: 'Proefaanbieder', agb_code: '98765432' } as never)
        .onConflict((c) => c.doNothing())
        .execute();
      const aanbieder = (await trx.selectFrom('aanbieder').select('id').executeTakeFirstOrThrow()).id;
      await ontvangen(trx, 'OB-1');
      expect(await foutVan(trx, () => ontvangen(trx, 'OB-2', { identificatie: 'OB-1' }))).toMatch(/eenmalig/);
      expect(
        await foutVan(trx, () => ontvangen(trx, 'OB-2', { identificatie: 'OB-1', dagtekening: '2027-02-11' })),
      ).toBe('');
      expect(await foutVan(trx, () => ontvangen(trx, 'OB-2', { uitkomst: 'afgekeurd', inhoud: null }))).toMatch(
        /codes_bij_uitkomst/,
      );
      // Van een afgekeurd bericht blijft de inhoud weg.
      const afgekeurd = { uitkomst: 'afgekeurd', retourcodes: ['0001'] };
      expect(await foutVan(trx, () => ontvangen(trx, 'OB-2', afgekeurd))).toMatch(/inhoud_bij_uitkomst/);
      expect(await foutVan(trx, () => ontvangen(trx, 'OB-2', { ...afgekeurd, inhoud: null }))).toBe('');
      expect(await foutVan(trx, () => ontvangen(trx, 'OB-3', { inhoud: null }))).toMatch(/inhoud_bij_uitkomst/);
      const verzoek = (volgnummer: number, anders: object) =>
        trx
          .insertInto('jeugdverzoek')
          .values({
            id: `V-${volgnummer}`,
            bericht: 'OB-1',
            volgnummer,
            aanvraag: null,
            reden_zonder_zaak: null,
            aanbieder,
            referentie: 'REF-1',
            gezagsdrager_bekend: null,
            verwijzer_type: 'huisarts',
            verwijzer_naam: null,
            verwijzer_code: null,
            categorie: '45',
            code: null,
            ingangsdatum: '2027-03-01',
            einddatum: null,
            omvang_volume: null,
            omvang_eenheid: null,
            omvang_frequentie: null,
            budget: null,
            commentaar: null,
            verwerkt_op: OP,
            ...anders,
          })
          .execute();
      expect(await foutVan(trx, () => verzoek(1, {}))).toMatch(/zaak_of_reden/);
      await verzoek(1, { aanvraag: 'VA-0138' });
      await verzoek(2, { reden_zonder_zaak: 'kind onbekend' });
      expect(await foutVan(trx, () => verzoek(3, { reden_zonder_zaak: 'geen zin' }))).toMatch(/reden_geldig/);
      expect(await foutVan(trx, () => verzoek(2, { reden_zonder_zaak: 'kind onbekend' }))).toMatch(/pkey|per_product/);
      expect(await foutVan(trx, () => verzoek(3, { aanvraag: 'VA-0138' }))).toMatch(/een_per_zaak/);
      expect(await foutVan(trx, () => verzoek(3, { reden_zonder_zaak: 'kind onbekend', omvang_volume: 2 }))).toMatch(
        /omvang_heel/,
      );
    });
  });

  it('gezag is alleen vastgesteld met ouderlijk gezag dat niet in onderzoek is, en een brief hoort bij wie de bron noemde', async () => {
    await inTransactie(async (trx) => {
      await gezagsvraag(trx, 'GV-1');
      await trx.insertInto('jeugdgezagsdrager').values({ vraag: 'GV-1', ouder: 'ouder-0138' }).execute();
      expect(await foutVan(trx, () => gezagsvraag(trx, 'GV-2', { in_onderzoek: true }))).toMatch(/uitkomst_geldig/);
      expect(await foutVan(trx, () => gezagsvraag(trx, 'GV-2', { antwoord: 'voogdij' }))).toMatch(/uitkomst_geldig/);
      expect(
        await foutVan(trx, () =>
          gezagsvraag(trx, 'GV-2', { antwoord: 'bron niet bereikbaar', uitkomst: 'bron niet bereikbaar' }),
        ),
      ).toBe('');
      const opening = (aanvraag: string, ouder: string) =>
        trx
          .insertInto('jeugdbriefopening')
          .values({ vraag: 'GV-1', ouder, aanvraag, actor: 'u-jasmijn', tijdstip: OP })
          .execute();
      expect(await foutVan(trx, () => opening('VA-0138', 'ouder-0138'))).toMatch(/foreign key/);
      await zetJeugdbesluitKlaar(trx, '0138b');
      await opening('JA-0138b', 'ouder-0138');
      expect(await foutVan(trx, () => opening('JA-0138b', 'kind-0138'))).toMatch(/pkey|gezagsdrager/);
    });
  });

  it('een uitgaand bericht hoort bij een toewijzing of bij een ontvangen bericht, en per ontvangen bericht is er één antwoord', async () => {
    await inTransactie(async (trx) => {
      await ontvangen(trx, 'OB-1');
      await retour(trx, '900000000138');
      expect(await foutVan(trx, () => retour(trx, '900000000138'))).toMatch(/een_retour/);
      expect(await foutVan(trx, () => retour(trx, '900000000138', { aanleiding: 'bekendmaking' }))).toMatch(
        /past_bij_aanleiding/,
      );
      const rij = await trx
        .selectFrom('jeugdbericht_te_verzenden')
        .selectAll()
        .where('id', '=', '900000000138')
        .executeTakeFirst();
      expect(rij).toMatchObject({ toewijzing: null, ouder: null, bsn_ouder: null, geblokkeerd: false });
    });
  });

  it('de verzender voegt toe maar leest geen inhoud terug en maakt geen toewijzing; de app schrijft geen ontvangen bericht', async () => {
    await inTransactie(async (trx) => {
      const mag = async (rol: string, tabel: string, recht: string, kolom?: string) =>
        (
          await sql<{ mag: boolean }>`select ${
            kolom === undefined
              ? sql`has_table_privilege(${rol}, ${tabel}, ${recht})`
              : sql`has_column_privilege(${rol}, ${tabel}, ${kolom}, ${recht})`
          } as mag`.execute(trx)
        ).rows[0]?.mag;
      const verzender = 'ketenverzender_vlietdorp';
      const app = 'app_vlietdorp';
      expect(await mag(verzender, 'jeugdontvangenbericht', 'insert')).toBe(true);
      expect(await mag(verzender, 'jeugdontvangenbericht', 'select', 'inhoud')).toBe(false);
      expect(await mag(verzender, 'jeugdontvangenbericht', 'update')).toBe(false);
      expect(await mag(verzender, 'jeugduitgaandbericht', 'insert', 'ontvangen')).toBe(true);
      expect(await mag(verzender, 'jeugduitgaandbericht', 'insert', 'toewijzing')).toBe(false);
      expect(await mag(verzender, 'jeugdverzoek', 'select')).toBe(false);
      expect(await mag(verzender, 'nagebootst_verzoekbericht', 'insert')).toBe(false);
      expect(await mag(app, 'jeugdontvangenbericht', 'select')).toBe(true);
      expect(await mag(app, 'jeugdontvangenbericht', 'insert')).toBe(false);
      for (const tabel of ['jeugdverzoek', 'jeugdverwijzingstoets', 'jeugdgezagsvraag', 'jeugdbriefopening']) {
        expect(await mag(app, tabel, 'insert')).toBe(true);
        expect(await mag(app, tabel, 'update')).toBe(false);
        expect(await mag(app, tabel, 'delete')).toBe(false);
        for (const rol of ['kennisgever_vlietdorp', 'inkomen_vlietdorp'])
          expect(await mag(rol, tabel, 'select')).toBe(false);
      }
    });
  });

  it('een verwijzing telt niet mee bij de lopende beslistermijnen', async () => {
    await inTransactie(async (trx) => {
      const lopend = async () =>
        JSON.stringify((await sql`select * from lopende_termijnen('jeugd')`.execute(trx)).rows);
      const met = await lopend();
      await verwijzing(trx, 'VA-3');
      expect(await lopend()).toBe(met);
    });
  });

  it('up en down mogen twee keer; down weigert zolang er een verwijzing of een ontvangen bericht is, en zet alles terug', async () => {
    await inTransactie(async (trx) => {
      const standen = async () =>
        (
          await sql<{ tekst: string }>`select pg_get_functiondef('lopende_termijnen(text)'::regprocedure)
            || pg_get_viewdef('jeugdbericht_te_verzenden'::regclass) as tekst`.execute(trx)
        ).rows[0]?.tekst;
      const na = await standen();
      await m0138.up(trx);
      expect(await standen()).toBe(na);
      // Eerst weg wat andere tests in deze database achterlieten.
      await sql`truncate jeugdontvangenbericht cascade`.execute(trx);
      expect(await foutVan(trx, () => m0138.down(trx))).toContain('zonder aanvrager');
      await ontvangen(trx, 'OB-1');
      expect(await foutVan(trx, () => m0138.down(trx))).toContain('berichten van aanbieders ontvangen');
      await sql`truncate jeugdaanvraag, jeugdontvangenbericht cascade`.execute(trx);
      await m0138.down(trx);
      await m0138.down(trx);
      expect(await standen()).not.toMatch(/weg = 'portaal'|gezagsdrager/);
      expect(await foutVan(trx, () => verwijzing(trx, 'VA-4', { hulpvraag: 'x' }))).toMatch(/weg_geldig/);
      await m0138.up(trx);
      expect(await standen()).toBe(na);
      await verwijzing(trx, 'VA-4');
    });
  });
});
