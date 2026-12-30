import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ANDERE_OUDER_UITKOMSTEN, CONTACTMANIEREN } from '../jeugd/domain/andere-ouder.js';
import { BLOKKADEREDENEN } from '../jeugd/domain/blokkade.js';
import { beheerdatabase, maakJeugdLeeg } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0047 from './migraties/0047-jeugd-andere-ouder.js';
import * as m0049 from './migraties/0049-jeugdbesluit.js';
import * as m0050 from './migraties/0050-jeugdkennisgeving.js';
import * as m0052 from './migraties/0052-jeugdtoewijzing-aan-aanbieder.js';
import * as m0055 from './migraties/0055-ketenverzender-leest-tot-aangenomen.js';
import * as m0058 from './migraties/0058-jeugdbesluit-per-post.js';
import * as m0060 from './migraties/0060-alsnog-instemmen.js';
import * as m0071 from './migraties/0071-jeugdtoewijzing-zelf-afronden.js';
import * as m0072 from './migraties/0072-verzendpoging-zonder-uitkomst.js';
import * as m0073 from './migraties/0073-jeugdbesluit-terugsturen.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0047 (R-039 en R-040 in docs/context/jeugd/regels.md; ADR-0043): de rechten per rol, de grenzen van de tabellen, en
// dat up en down herhaalbaar zijn (LES-0014). Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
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

const TIJDSTIP = '2027-03-10T10:00:00Z';

/** Een ouder, een kind en een aanvraag, alleen binnen de transactie. */
async function gezin(trx: Transaction<Schema>): Promise<void> {
  await trx.insertInto('team').values({ id: 'proef-0047', naam: 'Proef', domein: 'jeugd' }).execute();
  await sql`insert into herkomst (id, soort) values ('h-0047', 'brp')`.execute(trx);
  await sql`insert into persoon (id, gegevens_herkomst) values ('ouder-0047', 'h-0047'), ('kind-0047', 'h-0047')`.execute(
    trx,
  );
  await trx
    .insertInto('jeugdaanvraag')
    .values({
      id: 'JA-0047',
      team: 'proef-0047',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
      datum_van_ontvangst: '2027-02-08',
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: 'Synthetische hulpvraag',
      instemming_portaal_op: null,
    })
    .execute();
}

const uitkomst = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdandereouder')
    .values({
      aanvraag: 'JA-0047',
      nummer: 1,
      uitkomst: 'bezwaar',
      dag: '2027-03-10',
      manier: 'telefoon',
      actor: 'u-proef',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

const blokkade = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdblokkade')
    .values({
      ouder: 'ouder-0047',
      jeugdige: 'kind-0047',
      nummer: 1,
      soort: 'geblokkeerd',
      reden: 'uitspraak nog niet in de bron',
      aanvraag: 'JA-0047',
      actor: 'u-proef',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

describe('migratie 0047: de andere ouder en de blokkade', () => {
  it('de app-rol leest en voegt toe; de vernietiger leest alleen de personen; de andere rollen niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rechten = async (rol: string) =>
        (
          await sql<{ recht: string }>`
            select t || ':' || lower(p) as recht
            from unnest(array['jeugdandereouder', 'jeugdblokkade']) t,
              unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
            where has_table_privilege(${`${rol}_vlietdorp`}, t, p) order by 1`.execute(trx)
        ).rows.map((r) => r.recht);
      expect(await rechten('app')).toEqual([
        'jeugdandereouder:insert',
        'jeugdandereouder:select',
        'jeugdblokkade:insert',
        'jeugdblokkade:select',
      ]);
      for (const rol of ['kennisgever', 'teambeheer', 'ketenverzender', 'vernietiger']) {
        expect(await rechten(rol), rol).toEqual([]);
      }
      await sql`set local role vernietiger_vlietdorp`.execute(trx);
      expect(await foutVan(trx, () => sql`select ouder, jeugdige from jeugdblokkade`.execute(trx))).toBe('');
      expect(await foutVan(trx, () => sql`select reden from jeugdblokkade`.execute(trx))).toMatch(/permission denied/);
      expect(await foutVan(trx, () => sql`select uitkomst from jeugdandereouder`.execute(trx))).toMatch(
        /permission denied/,
      );
    });
  });

  it('een uitkomst kent precies de waarden van het domein', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await gezin(trx);
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => uitkomst(trx, anders));
      for (const u of ANDERE_OUDER_UITKOMSTEN) expect(await fout({ uitkomst: u }), u).toBe('');
      for (const manier of CONTACTMANIEREN) expect(await fout({ manier }), manier).toBe('');
      expect(await fout({ uitkomst: 'akkoord' })).toMatch(/uitkomst_geldig/);
      expect(await fout({ manier: 'via via' })).toMatch(/manier_geldig/);
      expect(await fout({ nummer: 0 })).toMatch(/nummer_geldig/);
    });
  });

  it('een blokkade heeft een reden uit het domein, opheffen heeft er geen', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await gezin(trx);
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => blokkade(trx, anders));
      for (const reden of BLOKKADEREDENEN) expect(await fout({ reden }), reden).toBe('');
      expect(await fout({ reden: null })).toMatch(/reden_geldig/);
      expect(await fout({ reden: 'vermoeden' })).toMatch(/reden_geldig/);
      expect(await fout({ soort: 'opgeheven' })).toMatch(/reden_geldig/);
      expect(await fout({ soort: 'opgeheven', reden: null })).toBe('');
      expect(await fout({ soort: 'tijdelijk', reden: null })).toMatch(/soort_geldig/);
      expect(await fout({ jeugdige: 'ouder-0047' })).toMatch(/twee_personen/);
    });
  });

  it('up mag twee keer; down weigert zolang er iets is vastgelegd, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await maakJeugdLeeg(trx);
      await geefPogingenEenUitkomst(trx);
      await m0119.down(trx);
      await m0117.down(trx);
      await m0073.down(trx);
      await m0072.down(trx);
      await m0071.down(trx);
      await m0060.down(trx);
      await m0058.down(trx);
      await m0055.down(trx);
      await m0052.down(trx);
      await m0050.down(trx);
      await m0049.down(trx);
      await gezin(trx);
      await m0047.up(trx);
      for (const leg of [uitkomst, blokkade]) {
        await leg(trx);
        expect(await foutVan(trx, () => m0047.down(trx))).toContain('er is iets vastgelegd over een ouder');
        await sql`truncate jeugdblokkade, jeugdandereouder`.execute(trx);
      }
      await m0047.down(trx);
      await m0047.down(trx);
      await m0047.up(trx);
      await m0047.up(trx);
      await uitkomst(trx);
    });
  });
});
