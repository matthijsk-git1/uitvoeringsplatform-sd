import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { zetBedragenEnBeleid, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0094 from './migraties/0094-inkomen-berekenen.js';
import * as m0096 from './migraties/0096-inkomensbesluit-voorbereiden.js';
import * as m0097 from './migraties/0097-inkomensbesluit-vaststellen.js';
import * as m0098 from './migraties/0098-inkomen-draagkracht.js';
import * as m0099 from './migraties/0099-inkomensbesluit-bekendmaken.js';
import * as m0100 from './migraties/0100-betaalopdracht.js';
import * as m0101 from './migraties/0101-inkomensbesluit-niet-behandelen.js';
import * as m0102 from './migraties/0102-betaalpoging.js';
import * as m0103 from './migraties/0103-betaler.js';
import * as m0105 from './migraties/0105-betaalstop.js';
import * as m0106 from './migraties/0106-gevonden-betaling.js';
import * as m0107 from './migraties/0107-inkomen-na-het-besluit.js';
import * as m0108 from './migraties/0108-tweede-besluit-inkomen.js';
import * as m0109 from './migraties/0109-inkomensdossier-sluiten.js';
import * as m0110 from './migraties/0110-bewaartermijn-inkomen.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import * as m0115 from './migraties/0115-verzenddag-verbeteren.js';
import * as m0116 from './migraties/0116-stuk-na-het-besluit.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0094 (R-065 tot en met R-067 van inkomen; ADR-0048): rekenen. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(async () => {
  db = beheerdatabase('vlietdorp');
  await zetBedragenEnBeleid(db);
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx, (await zetBijstandsaanvraagKlaar(trx, randomUUID())).aanvraag);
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

const reken = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensberekening')
    .values({
      aanvraag,
      volgnummer: 1,
      regels: '2027-01-01, uitgave 1',
      eerdere_kosten: null,
      eerdere_kosten_herkomst: null,
      uit_vermogen: 0,
      vrijgesteld_inkomen_tienduizendsten: 1_737_660_000,
      inkomen_daarboven_tienduizendsten: 62_340_000,
      uit_inkomen_voor_afronden: '37404',
      uit_inkomen: 37_404,
      draagkracht: 37_404,
      draagkracht_nog_over: 37_404,
      zelf_te_dragen: 37_404,
      bijstand: 4_996,
      drempel: 'niet toegepast',
      drempelbedrag: null,
      actor: 'u-ivo',
      tijdstip: '2027-02-22T10:00:00Z',
      ...anders,
    })
    .execute();

describe('migratie 0094: rekenen bij bijzondere bijstand', () => {
  it('een berekening bestaat één keer, met bedragen vanaf nul en een drempel die klopt', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await reken(trx, aanvraag);
      expect(await fout(trx, () => reken(trx, aanvraag))).toContain('inkomensberekening_pkey');
      const tweede = (anders: object) => fout(trx, () => reken(trx, aanvraag, { volgnummer: 2, ...anders }));
      expect(await tweede({ uit_inkomen_voor_afronden: '21827.4' })).toBe('');
      expect(await tweede({ uit_inkomen_voor_afronden: '-1' })).toContain('uit_inkomen_geldig');
      expect(await tweede({ bijstand: -1 })).toContain('niet_negatief');
      expect(await tweede({ inkomen_daarboven_tienduizendsten: -1 })).toContain('niet_negatief');
      expect(await tweede({ drempel: 'erboven', drempelbedrag: 18_100 })).toBe('');
      expect(await tweede({ drempel: 'erboven' })).toContain('drempel_geldig');
      expect(await tweede({ drempelbedrag: 18_100 })).toContain('drempel_geldig');
      expect(await tweede({ drempel: 'eerdere kosten nodig', drempelbedrag: 18_100 })).toContain('drempel_geldig');
      expect(await tweede({ eerdere_kosten: 0, eerdere_kosten_herkomst: 'nota' })).toBe('');
      expect(await tweede({ eerdere_kosten: 0 })).toContain('eerdere_kosten_geldig');
      expect(await tweede({ eerdere_kosten: 0, eerdere_kosten_herkomst: ' ' })).toContain('eerdere_kosten_geldig');
      expect(await tweede({ eerdere_kosten: -1, eerdere_kosten_herkomst: 'nota' })).toContain('eerdere_kosten_geldig');
    });
  });

  it('ze wijst alleen naar eigen feiten en naar parameters die er zijn', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await reken(trx, aanvraag);
      const metFeit = (feit: number) =>
        fout(trx, () => trx.insertInto('inkomensberekening_feit').values({ aanvraag, berekening: 1, feit }).execute());
      expect(await metFeit(1)).toBe('');
      expect(await metFeit(99)).toContain('bij_feit');
      const metParameter = (parameter: string) =>
        fout(trx, () =>
          trx.insertInto('inkomensberekening_parameter').values({ aanvraag, berekening: 1, parameter }).execute(),
        );
      const { id } = await trx.selectFrom('parameter').select('id').limit(1).executeTakeFirstOrThrow();
      expect(await metParameter(id)).toBe('');
      expect(await metParameter('999999999')).toContain('foreign key');
      const kosten = (anders: object) =>
        fout(trx, () =>
          trx
            .insertInto('inkomensberekening_andere_kosten')
            .values({ aanvraag, berekening: 1, nummer: 1, bedrag: 100, herkomst: 'nota', ...anders })
            .execute(),
        );
      expect(await kosten({})).toBe('');
      expect(await kosten({ berekening: 2 })).toContain('bij_berekening');
      expect(await kosten({ bedrag: -1 })).toContain('bedrag_geldig');
      expect(await kosten({ herkomst: ' ' })).toContain('herkomst_geldig');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert (ADR-0050)', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensberekening', 'inkomensberekening_feit', 'inkomensberekening_parameter', 'inkomensberekening_andere_kosten']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(
      ['inkomen INSERT', 'inkomen SELECT', 'vernietiger DELETE']
        .flatMap((r) => {
          const [rol, recht] = r.split(' ');
          return ['', '_andere_kosten', '_feit', '_parameter'].map((t) => `${rol} inkomensberekening${t} ${recht}`);
        })
        .sort(),
    );
  });

  it('up mag twee keer; down weigert zolang er iets is berekend', async () => {
    await inTransactie(async (trx) => {
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await reken(trx, aanvraag);
      await m0094.up(trx);
      expect(await fout(trx, () => m0094.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensberekening cascade`.execute(trx);
      // Migratie 0096 wijst ernaar, en 0097 naar haar.
      await m0117.down(trx);
      await m0116.down(trx);
      await m0115.down(trx);
      await m0112.down(trx);
      await m0110.down(trx);
      await m0109.down(trx);
      await m0108.down(trx);
      await m0107.down(trx);
      await m0106.down(trx);
      await m0105.down(trx);
      await m0103.down(trx);
      await m0102.down(trx);
      await m0101.down(trx);
      await m0100.down(trx);
      await m0099.down(trx);
      await m0098.down(trx);
      await m0097.down(trx);
      await m0096.down(trx);
      await m0094.down(trx);
      await m0094.down(trx);
      await m0094.up(trx);
      await reken(trx, aanvraag);
    });
  });
});
