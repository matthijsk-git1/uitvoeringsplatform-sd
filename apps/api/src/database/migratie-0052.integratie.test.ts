import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOEWIJZINGSREDENEN } from '../jeugd/domain/aanbiedertoewijzing.js';
import { beheerdatabase, maakJeugdLeeg, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import type { Schema } from './schema.js';

// Migratie 0052 (R-044 en R-045 in docs/context/jeugd/regels.md; ADR-0044): de rechten van de app-rol en de verzender, de grenzen van
// de tabellen, wat de verzender over het gezin ziet, en dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in een
// transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Met een besluit over de aanvraag `JA-0052`. */
async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdbesluitKlaar(trx, '0052');
      await stappen(trx);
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

const TIJDSTIP = '2027-03-15T10:00:00Z';
const TABELLEN = [
  'jeugdaanbiedertoewijzing',
  'jeugdbericht_te_verzenden',
  'jeugdbevoegdheid',
  'jeugdketen_aanwijzing',
  'jeugdretourbericht',
  'jeugdtoewijzingstaak',
  'jeugduitgaandbericht',
  'jeugdverzendpoging',
];

const toewijzing = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdaanbiedertoewijzing')
    .values({
      id: 'JT-0052',
      aanvraag: 'JA-0052',
      toewijzingsnummer: 520052,
      aanbieder: 'aanbieder-vlietdorp',
      categorie: '45',
      code: 'VJ45',
      toegewezen_op: TIJDSTIP,
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang_volume: 2,
      omvang_eenheid: 'uur',
      omvang_frequentie: 'per week',
      reden_niet_via_berichtenverkeer: null,
      ...anders,
    })
    .execute();

const bericht = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugduitgaandbericht')
    .values({
      id: 'JU-0052',
      toewijzing: 'JT-0052',
      identificatie: '520052',
      dagtekening: '2027-03-15',
      aanleiding: 'bekendmaking',
      inhoud: '<synthetisch/>',
      gemaakt_op: TIJDSTIP,
      ...anders,
    })
    .execute();

const poging = (trx: Transaction<Schema>, volgnummer: number, uitkomst: string) =>
  trx
    .insertInto('jeugdverzendpoging')
    .values({ bericht: 'JU-0052', volgnummer, tijdstip: TIJDSTIP, uitkomst })
    .execute();

const taak = (trx: Transaction<Schema>, reden: string, over: string | null) =>
  trx
    .insertInto('jeugdtoewijzingstaak')
    .values({ toewijzing: 'JT-0052', bericht: over, reden, tijdstip: TIJDSTIP })
    .returning('id')
    .executeTakeFirstOrThrow();

const afsluiting = (trx: Transaction<Schema>, naam: string, toewijzingstaak: string | null, tijdstip = TIJDSTIP) =>
  trx
    .insertInto('jeugdtaakafsluiting')
    .values({
      aanvraag: 'JA-0052',
      taak: naam,
      toewijzingstaak,
      tijdstip,
      actor: 'u-proef',
      // Sinds migratie 0071 hoort bij een taak over de toewijzing een uitkomst.
      ...(naam === 'toewijzing' && { uitkomst: 'anders', toelichting: 'Synthetische toelichting' }),
    })
    .execute();

const vaststelling = (trx: Transaction<Schema>, id: string, uitkomst: string, tijdstip: string, handeling: string) =>
  trx
    .insertInto('jeugdbevoegdheid')
    .values({
      id,
      ouder: 'ouder-0052',
      jeugdige: 'kind-0052',
      aanvraag: 'JA-0052',
      handeling,
      bron: 'proef',
      antwoord: 'eenhoofdig ouderlijk gezag',
      uitkomst,
      tijdstip,
    })
    .execute();

const inDeView = (trx: Transaction<Schema>) =>
  trx.selectFrom('jeugdbericht_te_verzenden').selectAll().where('id', '=', 'JU-0052').execute();

describe('migratie 0052: de toewijzing van jeugdhulp aan de aanbieder', () => {
  it('elke rol heeft precies de rechten die ze nodig heeft', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rechten = async (rol: string) =>
        (
          await sql<{ recht: string }>`
            select t || ':' || lower(p) as recht
            from unnest(${TABELLEN}::text[]) t, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
            where has_table_privilege(${`${rol}_vlietdorp`}, t, p) order by 1`.execute(trx)
        ).rows.map((r) => r.recht);
      expect(await rechten('app')).toEqual([
        'jeugdaanbiedertoewijzing:insert',
        'jeugdaanbiedertoewijzing:select',
        'jeugdbevoegdheid:insert',
        'jeugdbevoegdheid:select',
        'jeugdretourbericht:select',
        'jeugdtoewijzingstaak:insert',
        'jeugdtoewijzingstaak:select',
        // Lezen alleen per kolom, zonder de XML.
        'jeugduitgaandbericht:insert',
        'jeugdverzendpoging:select',
      ]);
      expect(await rechten('ketenverzender')).toEqual([
        'jeugdbericht_te_verzenden:select',
        'jeugdbevoegdheid:insert',
        'jeugdketen_aanwijzing:select',
        'jeugdretourbericht:insert',
        'jeugdretourbericht:select',
        'jeugdtoewijzingstaak:insert',
        'jeugdtoewijzingstaak:select',
        // `jeugduitgaandbericht` sinds migratie 0055 alleen per kolom, zonder de XML.
        'jeugdverzendpoging:insert',
        'jeugdverzendpoging:select',
      ]);
      for (const rol of ['teambeheer', 'vernietiger']) expect(await rechten(rol), rol).toEqual([]);
    });
  });

  it('de app leest geen XML terug, en de verzender niets van het gezin buiten de view', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`set local role app_vlietdorp`.execute(trx);
      const lees = (kolom: 'inhoud' | 'gemaakt_op') => () =>
        trx.selectFrom('jeugduitgaandbericht').select(kolom).execute();
      expect(await foutVan(trx, lees('inhoud'))).toMatch(/permission denied/);
      expect(await foutVan(trx, lees('gemaakt_op'))).toBe('');
      expect(await foutVan(trx, () => inDeView(trx))).toMatch(/permission denied/);

      await sql`set local role ketenverzender_vlietdorp`.execute(trx);
      const vragen: Record<string, () => Promise<unknown>> = {
        'persoon.bsn': () => trx.selectFrom('persoon').select('bsn').execute(),
        'persoon.achternaam': () => trx.selectFrom('persoon').select('achternaam').execute(),
        jeugdaanvraag: () => trx.selectFrom('jeugdaanvraag').select('hulpvraag').execute(),
        jeugdbetrokkenheid: () => trx.selectFrom('jeugdbetrokkenheid').select('persoon').execute(),
        jeugdbevoegdheid: () => trx.selectFrom('jeugdbevoegdheid').select('antwoord').execute(),
        jeugdbesluit: () => trx.selectFrom('jeugdbesluit').select('aanvraag').execute(),
        'jeugdaanbiedertoewijzing.code': () => trx.selectFrom('jeugdaanbiedertoewijzing').select('code').execute(),
      };
      for (const [wat, vraag] of Object.entries(vragen)) {
        expect(await foutVan(trx, vraag), wat).toMatch(/permission denied/);
      }
    });
  });

  it('de view noemt een bericht tot het is aangenomen, met de blokkade van nu en de laatste toets voor een verzending', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await toewijzing(trx);
      await bericht(trx);
      expect(await inDeView(trx)).toMatchObject([
        {
          aanvraag: 'JA-0052',
          ouder: 'ouder-0052',
          jeugdige: 'kind-0052',
          geboortedatum: '2019-05-01',
          geblokkeerd: false,
          getoetst_op: null,
          getoetste_uitkomst: null,
        },
      ]);
      // Een toets bij een andere handeling telt niet mee.
      await vaststelling(trx, 'JV-1', 'bevoegd', '2027-03-15T10:01:00Z', 'verzenden');
      await vaststelling(trx, 'JV-2', 'niet bevoegd', '2027-03-15T10:02:00Z', 'verzenden');
      await vaststelling(trx, 'JV-3', 'bevoegd', '2027-03-15T10:03:00Z', 'mailen');
      expect(await inDeView(trx)).toMatchObject([
        { getoetst_op: new Date('2027-03-15T10:02:00Z'), getoetste_uitkomst: 'niet bevoegd' },
      ]);
      await trx
        .insertInto('jeugdblokkade')
        .values({
          ouder: 'ouder-0052',
          jeugdige: 'kind-0052',
          nummer: 1,
          soort: 'geblokkeerd',
          reden: 'uitspraak nog niet in de bron',
          aanvraag: 'JA-0052',
          actor: 'u-proef',
          tijdstip: TIJDSTIP,
        })
        .execute();
      expect(await inDeView(trx)).toMatchObject([{ geblokkeerd: true }]);
      await poging(trx, 1, 'transportfout');
      expect(await inDeView(trx)).toHaveLength(1);
      await poging(trx, 2, 'aangenomen');
      expect(await inDeView(trx)).toEqual([]);
    });
  });

  it('één toewijzing per besluit, één bericht bij de bekendmaking, één keer aangenomen en één retourbericht', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await toewijzing(trx);
      expect(await foutVan(trx, () => toewijzing(trx, { id: 'JT-2', toewijzingsnummer: 520053 }))).toMatch(
        /een_per_besluit/,
      );
      await bericht(trx);
      const tweede = { id: 'JU-2', identificatie: '520053' };
      expect(await foutVan(trx, () => bericht(trx, tweede))).toMatch(/een_bij_bekendmaking/);
      expect(await foutVan(trx, () => bericht(trx, { ...tweede, aanleiding: 'opnieuw versturen' }))).toBe('');
      const zelfdeNummer = { id: 'JU-2', aanleiding: 'opnieuw versturen' };
      expect(await foutVan(trx, () => bericht(trx, zelfdeNummer))).toMatch(/identificatie_uniek/);
      const andereDag = { ...tweede, aanleiding: 'opnieuw versturen', dagtekening: '2027-03-16' };
      expect(await foutVan(trx, () => bericht(trx, andereDag))).toMatch(/dagtekening_klopt/);
      await poging(trx, 1, 'aangenomen');
      expect(await foutVan(trx, () => poging(trx, 2, 'aangenomen'))).toMatch(/een_aangenomen/);
      const retour = (uitkomst: string, retourcodes: string[]) =>
        trx
          .insertInto('jeugdretourbericht')
          .values({
            bericht: 'JU-0052',
            uitkomst,
            retourcodes,
            identificatie_retour: '1',
            dagtekening_retour: '2027-03-16',
            ontvangen_op: TIJDSTIP,
          })
          .execute();
      expect(await foutVan(trx, () => retour('goedgekeurd', ['0001']))).toMatch(/codes_bij_uitkomst/);
      await retour('afgekeurd', ['0001']);
      expect(await foutVan(trx, () => retour('afgekeurd', ['0001']))).toMatch(/jeugdretourbericht_pkey/);
    });
  });

  it('een taak kent precies de redenen van het domein, met of zonder bericht, en sluit precies één keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await toewijzing(trx);
      await bericht(trx);
      for (const reden of TOEWIJZINGSREDENEN) {
        const uitkomsten = [
          await foutVan(trx, () => taak(trx, reden, 'JU-0052')),
          await foutVan(trx, () => taak(trx, reden, null)),
        ];
        expect(
          uitkomsten.filter((u) => u === ''),
          reden,
        ).toHaveLength(1);
        expect(uitkomsten.join(), reden).toMatch(/reden_geldig/);
      }
      expect(await foutVan(trx, () => taak(trx, 'iets anders', null))).toMatch(/reden_geldig/);

      const { id } = await taak(trx, 'afgekeurd', 'JU-0052');
      expect(await foutVan(trx, () => taak(trx, 'afgekeurd', 'JU-0052'))).toMatch(/een_per_antwoord/);
      expect(await foutVan(trx, () => afsluiting(trx, 'toewijzing', null))).toMatch(/toewijzingstaak_klopt/);
      expect(await foutVan(trx, () => afsluiting(trx, 'bevoegdheid veranderd', id))).toMatch(/toewijzingstaak_klopt/);
      await afsluiting(trx, 'toewijzing', id);
      const later = '2027-03-16T10:00:00Z';
      expect(await foutVan(trx, () => afsluiting(trx, 'toewijzing', id, later))).toMatch(/een_per_toewijzingstaak/);
    });
  });

  it('het concept: een reden met inhoud en een Nederlands telefoonnummer, of niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const zet = (velden: Record<string, string | null>) =>
        foutVan(trx, () =>
          trx.updateTable('jeugdbesluitconcept').set(velden).where('aanvraag', '=', 'JA-0052').execute(),
        );
      expect(await zet({ reden_niet_via_berichtenverkeer: 'een reden', telefoon_ouder: '0612345678' })).toBe('');
      expect(await zet({ reden_niet_via_berichtenverkeer: ' ' })).toMatch(/reden_geldig/);
      expect(await zet({ reden_niet_via_berichtenverkeer: 'x'.repeat(501) })).toMatch(/reden_geldig/);
      for (const telefoon_ouder of ['112', '06-12345678', '+31612345678']) {
        expect(await zet({ telefoon_ouder }), telefoon_ouder).toMatch(/telefoon_geldig/);
      }
    });
  });

  it('up mag twee keer; down weigert zolang er een toewijzing is, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0052.up(trx);
      await toewijzing(trx);
      expect(await foutVan(trx, () => m0052.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`delete from jeugdaanbiedertoewijzing`.execute(trx);
      // De view van 0055 hangt aan de tabel; terug gaat in omgekeerde volgorde.
      await geefPogingenEenUitkomst(trx);
      await m0072.down(trx);
      await m0071.down(trx);
      await m0055.down(trx);
      await m0052.down(trx);
      await m0052.down(trx);
      await m0052.up(trx);
      await toewijzing(trx);
      await bericht(trx);
      expect(await inDeView(trx)).toHaveLength(1);
    });
  });
});
