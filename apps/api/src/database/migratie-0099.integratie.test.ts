import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BESLOTEN_OP,
  maakInkomenLeeg,
  zetBijstandsaanvraagKlaar,
  zetInkomensbesluit,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0099 from './migraties/0099-inkomensbesluit-bekendmaken.js';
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
import type { Schema } from './schema.js';

// Migratie 0099 (R-060 en R-068 van inkomen; ADR-0031): een besluit bekendmaken en later alsnog instemmen. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011). Synthetische ID's.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Een vastgesteld besluit van 22 februari 2027 op een aanvraag zonder instemming met het portaal. */
const inTransactie = async (
  werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>,
  eerst?: typeof maakInkomenLeeg,
) =>
  expect(
    db.transaction().execute(async (trx) => {
      await eerst?.(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await zetInkomensbesluit(trx, aanvraag);
      await werk(trx, aanvraag);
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

const maakBekend = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbekendmaking')
    .values({
      aanvraag,
      volgnummer: 1,
      kanaal: 'post',
      bekendgemaakt_op: '2027-02-22',
      bezwaar_tot: '2027-04-05',
      actor: 'u-ivo',
      tijdstip: '2027-02-24T10:00:00Z',
      ...anders,
    })
    .execute();
const VIA_PORTAAL = { kanaal: 'portaal', tijdstip: BESLOTEN_OP };
const stemIn = (trx: Transaction<Schema>, aanvraag: string) =>
  trx.insertInto('inkomensinstemming').values({ aanvraag, tijdstip: '2027-02-20T10:00:00Z' }).execute();
const bericht = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbericht')
    .values({
      id: randomUUID(),
      aanvraag,
      soort: 'besluit',
      besluit: 1,
      inhoud: '{}',
      datum: '2027-02-22',
      toegankelijk_op: BESLOTEN_OP,
      ...anders,
    })
    .execute();

describe('migratie 0099: een besluit over bijzondere bijstand bekendmaken', () => {
  it('per post: op of na de dagtekening, niet in de toekomst, met minstens zes weken voor bezwaar, en één keer', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const poging = (anders: object) => fout(trx, () => maakBekend(trx, aanvraag, anders));
      expect(await poging({ bekendgemaakt_op: '2027-02-21' })).toContain('voordat het is vastgesteld');
      expect(await poging({ bekendgemaakt_op: '2027-02-25', bezwaar_tot: '2027-04-08' })).toContain('kanaal_geldig');
      expect(await poging({ bezwaar_tot: '2027-04-04' })).toContain('zes_weken_bezwaar');
      expect(await poging({ kanaal: 'mail' })).toContain('kanaal_geldig');
      expect(await poging({ volgnummer: 2 })).toContain('inkomensbekendmaking_van_besluit');
      await maakBekend(trx, aanvraag);
      expect(await poging({})).toContain('inkomensbekendmaking_pkey');
    });
  });

  it('via het portaal: alleen met instemming, ook als die later kwam, en alleen vandaag', async () => {
    await inTransactie(async (trx, aanvraag) => {
      expect(await fout(trx, () => maakBekend(trx, aanvraag, VIA_PORTAAL))).toContain('zonder instemming');
      await stemIn(trx, aanvraag);
      expect(await fout(trx, () => stemIn(trx, aanvraag))).toContain('inkomensinstemming_pkey');
      const later = { ...VIA_PORTAAL, tijdstip: '2027-02-23T10:00:00Z' };
      expect(await fout(trx, () => maakBekend(trx, aanvraag, later))).toContain('kanaal_geldig');
      await maakBekend(trx, aanvraag, VIA_PORTAAL);
    });
  });

  it('het bericht hoort bij een bekendmaking via het portaal, één per besluit', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const poging = (anders: object = {}) => fout(trx, () => bericht(trx, aanvraag, anders));
      expect(await poging()).toContain('inkomensbericht_van_bekendmaking');
      await sql`savepoint post`.execute(trx);
      await maakBekend(trx, aanvraag);
      expect(await poging()).toContain('inkomensbericht_van_bekendmaking');
      await sql`rollback to savepoint post`.execute(trx);
      await stemIn(trx, aanvraag);
      await maakBekend(trx, aanvraag, VIA_PORTAAL);
      expect(await poging({ besluit: null })).toContain('inkomensbericht_soort_geldig');
      expect(await poging({ soort: 'ontvangstbevestiging' })).toContain('inkomensbericht_soort_geldig');
      await bericht(trx, aanvraag);
      expect(await poging()).toContain('inkomensbericht_een_per_soort');
      // De andere soorten blijven één per aanvraag.
      const eerste = { soort: 'ontvangstbevestiging', besluit: null };
      await bericht(trx, aanvraag, eerste);
      expect(await poging(eerste)).toContain('inkomensbericht_een_per_soort');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ wie: string }>`
      select r.rolname || ' ' || t || ' ' || p as wie
      from pg_roles r, unnest(array['inkomensbekendmaking', 'inkomensinstemming']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where r.rolname like '%\\_vlietdorp' and not r.rolsuper
        and not pg_has_role(r.oid, (select relowner from pg_class where oid = 'inkomensbekendmaking'::regclass), 'member')
        and has_table_privilege(r.oid, t::regclass, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.wie)).toEqual([
      'inkomen_vlietdorp inkomensbekendmaking INSERT',
      'inkomen_vlietdorp inkomensbekendmaking SELECT',
      'inkomen_vlietdorp inkomensinstemming INSERT',
      'inkomen_vlietdorp inkomensinstemming SELECT',
      'vernietiger_vlietdorp inkomensbekendmaking DELETE',
      'vernietiger_vlietdorp inkomensinstemming DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een bekendmaking of een instemming is', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await sql`savepoint leeg`.execute(trx);
      await stemIn(trx, aanvraag);
      await m0099.up(trx);
      expect(await fout(trx, () => m0099.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
      await maakBekend(trx, aanvraag);
      expect(await fout(trx, () => m0099.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`rollback to savepoint leeg`.execute(trx);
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
      await m0099.down(trx);
      await m0099.down(trx);
      expect(await fout(trx, () => bericht(trx, aanvraag, { besluit: undefined }))).toContain('soort_geldig');
      await m0099.up(trx);
      await maakBekend(trx, aanvraag);
    }, maakInkomenLeeg);
  });
});
