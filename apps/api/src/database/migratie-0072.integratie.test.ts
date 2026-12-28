import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UITKOMSTEN_POGING } from '../berichtenverkeer/domain/verzending.js';
import { beheerdatabase, maakJeugdLeeg, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import type { Schema } from './schema.js';

// Migratie 0072 (R-033 van de Wmo, R-045 van jeugd; ADR-0044, aanvulling 2026-12-24; AUD-044): een poging begint zonder uitkomst, en krijgt
// er één keer een. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const TIJDSTIP = '2027-03-15T10:00:00Z';
const TABELLEN = ['verzendpoging', 'jeugdverzendpoging'] as const;
type Tabel = (typeof TABELLEN)[number];
const BERICHT = { verzendpoging: 'WU-0072', jeugdverzendpoging: 'JU-0072' } as const;

/** Met één bericht per domein, zonder pogingen. */
async function metBerichten(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await maakJeugdLeeg(trx);
      await zetJeugdbesluitKlaar(trx, '0072');
      await sql`
        with a as (insert into jeugdaanbiedertoewijzing (id, aanvraag, toewijzingsnummer, aanbieder, categorie, code, toegewezen_op,
            ingangsdatum, einddatum, omvang_volume, omvang_eenheid, omvang_frequentie)
          values ('JT-0072', 'JA-0072', 710072, 'aanbieder-vlietdorp', '45', 'VJ45', ${TIJDSTIP}, '2027-04-01', '2027-09-30', 2, 'uur',
            'per week') returning id)
        insert into jeugduitgaandbericht (id, toewijzing, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
          select ${BERICHT.jeugdverzendpoging}, id, '710072', '2027-03-15', 'bekendmaking', '<synthetisch/>', ${TIJDSTIP} from a`.execute(
        trx,
      );
      // Voor de Wmo is alleen het bericht nodig; de zaak eromheen toetst migratie 0032.
      await sql`set local session_replication_role = replica`.execute(trx);
      await sql`insert into uitgaand_bericht (id, toewijzing, soort, identificatie, dagtekening, aanleiding, inhoud, gemaakt_op)
        values (${BERICHT.verzendpoging}, 'WT-0072', 'WMO301', '720072', '2027-03-15', 'bekendmaking', '<synthetisch/>', ${TIJDSTIP})`.execute(
        trx,
      );
      await sql`set local session_replication_role = origin`.execute(trx);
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
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test, geen invoer
  await sql.raw(fout === '' ? 'release savepoint poging' : 'rollback to savepoint poging').execute(trx);
  return fout;
}

async function alsRol<T>(trx: Transaction<Schema>, rol: string, werk: () => Promise<T>): Promise<T> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste rolnaam uit deze test, geen invoer
  await sql`set local role ${sql.id(`${rol}_vlietdorp`)}`.execute(trx);
  const uitkomst = await werk();
  await sql`reset role`.execute(trx);
  return uitkomst;
}

const poging = (trx: Transaction<Schema>, tabel: Tabel, volgnummer: number, uitkomst: string) =>
  sql`insert into ${sql.table(tabel)} (bericht, volgnummer, tijdstip, uitkomst)
    values (${BERICHT[tabel]}, ${volgnummer}, ${TIJDSTIP}, ${uitkomst})`.execute(trx);

const zet = (trx: Transaction<Schema>, tabel: Tabel, volgnummer: number, kolom: string, waarde: unknown) =>
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste kolomnamen uit deze test, geen invoer
  sql`update ${sql.table(tabel)} set ${sql.ref(kolom)} = ${waarde}
    where bericht = ${BERICHT[tabel]} and volgnummer = ${volgnummer}`.execute(trx);

describe('migratie 0072: een verzendpoging begint zonder uitkomst', () => {
  it.each(TABELLEN)('%s: de verzender legt de uitkomst één keer vast, en verandert verder niets', async (tabel) => {
    await metBerichten(async (trx) => {
      await alsRol(trx, 'ketenverzender', async () => {
        for (const [i, uitkomst] of UITKOMSTEN_POGING.entries()) await poging(trx, tabel, i + 1, uitkomst);
        const onbekend = UITKOMSTEN_POGING.indexOf('onbekend') + 1;
        expect(await foutVan(trx, () => poging(trx, tabel, 9, 'misschien'))).toMatch(/uitkomst_geldig/);
        expect(await foutVan(trx, () => zet(trx, tabel, onbekend, 'uitkomst', 'onbekend'))).toMatch(/één keer/);
        // Hoogstens één aangenomen poging per bericht, ook als ze pas later zo heet.
        expect(await foutVan(trx, () => zet(trx, tabel, onbekend, 'uitkomst', 'aangenomen'))).toMatch(/een_aangenomen/);
        expect(await foutVan(trx, () => zet(trx, tabel, onbekend, 'uitkomst', 'transportfout'))).toBe('');
        expect(await foutVan(trx, () => zet(trx, tabel, onbekend, 'uitkomst', 'aangenomen'))).toMatch(/één keer/);
        expect(await foutVan(trx, () => zet(trx, tabel, onbekend, 'tijdstip', TIJDSTIP))).toMatch(/permission denied/);
        expect(await foutVan(trx, () => sql`delete from ${sql.table(tabel)}`.execute(trx))).toMatch(
          /permission denied/,
        );
      });
      // De app-rol wijzigt niets, en ook de beheerrol verandert een vaststaande uitkomst niet.
      await poging(trx, tabel, 7, 'onbekend');
      const alsApp = await alsRol(trx, 'app', () => foutVan(trx, () => zet(trx, tabel, 7, 'uitkomst', 'aangenomen')));
      expect(alsApp).toMatch(/permission denied/);
      expect(await foutVan(trx, () => zet(trx, tabel, 1, 'uitkomst', 'transportfout'))).toMatch(/één keer/);
    });
  });

  it('up is herhaalbaar; down geeft het oude schema terug, maar niet met een poging zonder uitkomst', async () => {
    await metBerichten(async (trx) => {
      await m0072.up(trx);
      await geefPogingenEenUitkomst(trx);
      for (const tabel of TABELLEN) {
        await poging(trx, tabel, 1, 'onbekend');
        expect(await foutVan(trx, () => m0072.down(trx))).toMatch(/zonder uitkomst/);
        await zet(trx, tabel, 1, 'uitkomst', 'transportfout');
      }
      await m0072.down(trx);
      await m0072.down(trx);
      for (const tabel of TABELLEN) {
        expect(await foutVan(trx, () => poging(trx, tabel, 2, 'onbekend'))).toMatch(/uitkomst_geldig/);
        const alsVerzender = await alsRol(trx, 'ketenverzender', () =>
          foutVan(trx, () => zet(trx, tabel, 1, 'uitkomst', 'aangenomen')),
        );
        expect(alsVerzender).toMatch(/permission denied/);
      }
      await m0072.up(trx);
      for (const tabel of TABELLEN) await poging(trx, tabel, 2, 'onbekend');
    });
  });
});
