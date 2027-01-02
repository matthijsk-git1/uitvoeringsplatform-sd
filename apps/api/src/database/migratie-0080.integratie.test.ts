import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maakInkomenLeeg } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0080 from './migraties/0080-zaaknummer.js';
import * as m0089 from './migraties/0089-inkomensaanvraag.js';
import * as m0090 from './migraties/0090-inkomensdocument.js';
import * as m0091 from './migraties/0091-inkomensbericht.js';
import * as m0092 from './migraties/0092-inkomen-behandelen.js';
import * as m0093 from './migraties/0093-inkomen-beoordelen.js';
import * as m0094 from './migraties/0094-inkomen-berekenen.js';
import * as m0095 from './migraties/0095-inkomen-aanvullen.js';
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
import * as m0138 from './migraties/0138-partner-bij-bijstand.js';
import type { Schema } from './schema.js';

// Migratie 0080 (R-051; ADR-0024, aanvulling 2026-12-25; AUD-019): elke zaak krijgt een kort nummer uit één reeks voor Wmo en Jeugd. Als
// beheerrol in een transactie die altijd teruggaat (LES-0011).
const M = `zaaknummer-${randomUUID().slice(0, 8)}`;
const JAAR = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', year: 'numeric' }).format(new Date());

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
      // Deze test kan als eerste lopen (LES-0011): dan is er nog geen Jeugdteam.
      await trx
        .insertInto('team')
        .values({ id: 'jeugd', naam: 'Synthetisch Jeugdteam', domein: 'jeugd' })
        .onConflict((c) => c.doNothing())
        .execute();
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht als de app-rol, binnen een savepoint; leeg als het lukt. */
async function foutAlsApp(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  await sql`set local role app_vlietdorp`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  await sql`reset role`.execute(trx);
  return fout;
}

async function voegToe(trx: Transaction<Schema>, tabel: 'melding' | 'jeugdaanvraag', id: string, dag: string) {
  const ontvangen = `${dag}T09:00:00.000Z`;
  if (tabel === 'melding') {
    await trx
      .insertInto('melding')
      .values({ id, meldingsdatum: dag, ontvangen_op: ontvangen, team: 'standaard' })
      .execute();
  } else {
    await trx
      .insertInto('jeugdaanvraag')
      .values({
        id,
        team: 'jeugd',
        weg: 'portaal',
        ontvangen_op: ontvangen,
        datum_van_ontvangst: dag,
        voorziening: 'jeugdhulp-ambulant',
        hulpvraag: 'synthetisch',
        instemming_portaal_op: null,
      })
      .execute();
  }
}

const nummerVan = async (trx: Transaction<Schema>, tabel: 'melding' | 'jeugdaanvraag', id: string) =>
  (await trx.selectFrom(tabel).select('zaaknummer').where('id', '=', id).executeTakeFirstOrThrow()).zaaknummer;

const volgnummer = (zaaknummer: string) => Number(zaaknummer.slice(5));

describe('migratie 0080: het zaaknummer', () => {
  it('één reeks voor de Wmo en Jeugd, met het jaar van registreren en zes cijfers', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await voegToe(trx, 'melding', `${M}-1`, '2026-01-05');
      await voegToe(trx, 'jeugdaanvraag', `${M}-2`, '2026-01-05');
      const [eerste, tweede] = [
        await nummerVan(trx, 'melding', `${M}-1`),
        await nummerVan(trx, 'jeugdaanvraag', `${M}-2`),
      ];

      expect(eerste).toMatch(new RegExp(`^${JAAR}-[0-9]{6}$`));
      expect(volgnummer(tweede)).toBe(volgnummer(eerste) + 1);
    });
  });

  it('na 999.999 wordt het nummer langer en niet afgekapt', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`alter sequence zaaknummer_reeks restart with 1000000`.execute(trx);
      await voegToe(trx, 'melding', `${M}-1`, '2026-01-05');
      expect(await nummerVan(trx, 'melding', `${M}-1`)).toBe(`${JAAR}-1000000`);
    });
  });

  it('de app-rol krijgt een nummer en wijzigt het nooit; twee keer hetzelfde kan niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      expect(await foutAlsApp(trx, () => voegToe(trx, 'melding', `${M}-1`, '2026-01-05'))).toBe('');
      expect(await foutAlsApp(trx, () => voegToe(trx, 'jeugdaanvraag', `${M}-2`, '2026-01-05'))).toBe('');

      await voegToe(trx, 'melding', `${M}-1`, '2026-01-05');
      await voegToe(trx, 'jeugdaanvraag', `${M}-2`, '2026-01-05');
      for (const tabel of ['melding', 'jeugdaanvraag'] as const) {
        expect(
          await foutAlsApp(trx, () => sql`update ${sql.table(tabel)} set zaaknummer = '2026-000001'`.execute(trx)),
        ).toContain('permission denied');
      }
      const bestaand = await nummerVan(trx, 'melding', `${M}-1`);
      await expect(
        trx
          .insertInto('melding')
          .values({ id: `${M}-3`, meldingsdatum: '2026-01-05', team: 'standaard', zaaknummer: bestaand })
          .execute(),
      ).rejects.toThrow('melding_zaaknummer_uniek');
    });
  });

  it('een zaak van vóór de migratie krijgt een nummer op volgorde van ontvangst, met het jaar van ontvangst', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Een aanvraag van Inkomen neemt haar nummer uit dezelfde reeks (migratie 0089).
      await maakInkomenLeeg(trx);
      await m0138.down(trx);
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
      await m0095.down(trx);
      await m0094.down(trx);
      await m0093.down(trx);
      await m0092.down(trx);
      await m0091.down(trx);
      await m0090.down(trx);
      await m0089.down(trx);
      await m0080.down(trx);
      await m0080.down(trx);
      await voegToe(trx, 'melding', `${M}-laat`, '1999-03-02');
      await voegToe(trx, 'jeugdaanvraag', `${M}-midden`, '1999-03-01');
      await voegToe(trx, 'melding', `${M}-vroeg`, '1998-12-31');

      await m0080.up(trx);
      const nummers = [
        await nummerVan(trx, 'melding', `${M}-vroeg`),
        await nummerVan(trx, 'jeugdaanvraag', `${M}-midden`),
        await nummerVan(trx, 'melding', `${M}-laat`),
      ];
      expect(nummers).toEqual(['1998-000001', '1999-000002', '1999-000003']);

      // Nog een keer: niets verandert, en de volgende zaak gaat verder.
      await m0080.up(trx);
      expect(await nummerVan(trx, 'melding', `${M}-vroeg`)).toBe('1998-000001');
    });
  });
});
