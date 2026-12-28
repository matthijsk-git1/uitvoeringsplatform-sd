import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MEDIATYPEN } from '../documentinhoud/domain/inhoud.js';
import { MAX_ONDERDEEL } from '../jeugd/domain/beoordeling.js';
import { JEUGDDOCUMENTSOORTEN } from '../jeugd/domain/document.js';
import { beheerdatabase, maakJeugdLeeg } from '../testhulp/jeugd.testhulp.js';
import { geefPogingenEenUitkomst } from '../testhulp/verzendpoging.testhulp.js';
import * as m0048 from './migraties/0048-jeugd-beoordeling.js';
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

// Migratie 0048 (R-042 in docs/context/jeugd/regels.md; ADR-0030): de rechten per rol, de grenzen van de tabellen, en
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

const TIJDSTIP = '2027-03-01T10:00:00Z';

/** Een aanvraag, alleen binnen de transactie. */
async function aanvraag(trx: Transaction<Schema>): Promise<void> {
  await trx.insertInto('team').values({ id: 'proef-0048', naam: 'Proef', domein: 'jeugd' }).execute();
  await trx
    .insertInto('jeugdaanvraag')
    .values({
      id: 'JA-0048',
      team: 'proef-0048',
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
      datum_van_ontvangst: '2027-02-08',
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: 'Synthetische hulpvraag',
      instemming_portaal_op: null,
    })
    .execute();
}

const beoordeling = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugdbeoordeling')
    .values({
      aanvraag: 'JA-0048',
      versie: 1,
      hulpvraag: '',
      problemen: '',
      nodige_hulp: '',
      eigen_mogelijkheden: '',
      andere_wet: '',
      betrokkenheid_kind: '',
      verantwoordelijke: '',
      actor: 'u-proef',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

const document = (trx: Transaction<Schema>, anders: Record<string, unknown> = {}) =>
  trx
    .insertInto('jeugddocument')
    .values({
      id: 'JD-0048',
      aanvraag: 'JA-0048',
      soort: 'ander stuk',
      mediatype: 'application/pdf',
      grootte: 20,
      sha256: 'a'.repeat(64),
      objectsleutel: 'proef-0048',
      objectversie: 'v1',
      actor: 'u-proef',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

const vrijgave = (trx: Transaction<Schema>) =>
  trx
    .insertInto('jeugddocumentvrijgave')
    .values({ document: 'JD-0048', actor: 'u-proef', tijdstip: TIJDSTIP })
    .execute();

describe('migratie 0048: de beoordeling en de documenten', () => {
  it('de app-rol leest en voegt toe; elke andere rol heeft hier niets, ook niet op een kolom', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rechten = async (rol: string) =>
        (
          await sql<{ recht: string }>`
            select t || ':' || lower(p) as recht
            from unnest(array['jeugdbeoordeling', 'jeugddocument', 'jeugddocumentvrijgave']) t,
              unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p
            where has_any_column_privilege(${`${rol}_vlietdorp`}, t, p)
            union all
            select t || ':' || lower(p) from unnest(array['jeugdbeoordeling', 'jeugddocument', 'jeugddocumentvrijgave']) t,
              unnest(array['DELETE', 'TRUNCATE']) p
            where has_table_privilege(${`${rol}_vlietdorp`}, t, p) order by 1`.execute(trx)
        ).rows.map((r) => r.recht);
      expect(await rechten('app')).toEqual(
        ['jeugdbeoordeling', 'jeugddocument', 'jeugddocumentvrijgave'].flatMap((t) => [`${t}:insert`, `${t}:select`]),
      );
      for (const rol of ['kennisgever', 'teambeheer', 'ketenverzender', 'vernietiger']) {
        expect(await rechten(rol), rol).toEqual([]);
      }
    });
  });

  it('een beoordeling: leeg mag, te lang niet, en bij de verantwoordelijke geen nummer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => beoordeling(trx, anders));
      expect(await fout({})).toBe('');
      expect(await fout({ andere_wet: 'x'.repeat(MAX_ONDERDEEL) })).toBe('');
      expect(await fout({ andere_wet: 'x'.repeat(MAX_ONDERDEEL + 1) })).toMatch(/tekst_kort/);
      expect(await fout({ verantwoordelijke: 'professional 12345' })).toMatch(/geen_nummer/);
      expect(await fout({ versie: 0 })).toMatch(/versie_geldig/);
    });
  });

  it('een document kent precies de soorten en typen van het domein, en wordt hoogstens één keer vrijgegeven', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aanvraag(trx);
      const fout = (anders: Record<string, unknown>) => foutVan(trx, () => document(trx, anders));
      for (const soort of JEUGDDOCUMENTSOORTEN) expect(await fout({ soort }), soort).toBe('');
      for (const mediatype of MEDIATYPEN) expect(await fout({ mediatype }), mediatype).toBe('');
      expect(await fout({ soort: 'medisch advies' })).toMatch(/soort_geldig/);
      expect(await fout({ mediatype: 'text/html' })).toMatch(/mediatype_geldig/);
      expect(await fout({ grootte: 5 * 1024 * 1024 + 1 })).toMatch(/grootte_geldig/);
      expect(await fout({ sha256: 'x' })).toMatch(/sha256_hex/);
      await document(trx);
      await vrijgave(trx);
      expect(await foutVan(trx, () => vrijgave(trx))).toMatch(/vrijgave_pkey/);
    });
  });

  it('up mag twee keer; down weigert zolang er iets is vastgelegd, en mag daarna twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const leeg = sql`truncate jeugddocumentvrijgave, jeugddocument, jeugdbeoordeling`;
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
      await aanvraag(trx);
      await m0048.up(trx);
      for (const leg of [beoordeling, document]) {
        await leg(trx);
        expect(await foutVan(trx, () => m0048.down(trx))).toContain('de tabellen gaan niet weg');
        await leeg.execute(trx);
      }
      await m0048.down(trx);
      await m0048.down(trx);
      await m0048.up(trx);
      await m0048.up(trx);
      await beoordeling(trx);
    });
  });
});
