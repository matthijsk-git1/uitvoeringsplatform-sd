import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0118 from './migraties/0118-aanbieding-op-aanbod.js';
import * as m0119 from './migraties/0119-aanbod-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0118 (R-028 van wmo-aanvraag en R-043 van jeugd; ADR-0052, aanvulling 2026-12-28): welke aanbieder en welk product er bij het aanbieden
// golden. Een rij van vóór de migratie, zoals uit een oudere back-up, zegt dat ze het niet weet; up is herhaalbaar en down kan terug (LES-0014). Als
// beheerrol in een transactie die altijd teruggaat (LES-0011).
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

async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

/** Een aanvraag van de Wmo en een van Jeugd, elk aangeboden zoals vóór de migratie. */
async function aangebodenZonderAanbod(trx: Transaction<Schema>): Promise<void> {
  await sql`insert into melding (id, meldingsdatum, team) values ('M-M0118', '2027-01-11', 'standaard')`.execute(trx);
  await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
    values ('A-M0118', 'M-M0118', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
  await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
    values ('A-M0118', 1, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
  await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
    values ('A-M0118', 1, 0, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);

  await zetJeugdaanvraagKlaar(trx, '0118');
  await sql`insert into jeugdbeoordeling (aanvraag, versie, hulpvraag, problemen, nodige_hulp, eigen_mogelijkheden, andere_wet,
      betrokkenheid_kind, verantwoordelijke, actor, tijdstip)
    values ('JA-0118', 1, 'x', 'x', 'x', 'x', 'x', 'x', 'jeugdprofessional', 'u-proef', '2027-02-09T09:00:00Z')`.execute(
    trx,
  );
  await sql`insert into jeugdbesluitconcept (aanvraag, versie, actor, tijdstip)
    values ('JA-0118', 1, 'u-proef', '2027-02-09T09:00:00Z')`.execute(trx);
  await sql`insert into jeugdaanbieding (aanvraag, concept, beoordeling, actor, tijdstip)
    values ('JA-0118', 1, 1, 'u-proef', '2027-02-09T09:00:00Z')`.execute(trx);
}

const wmo = (trx: Transaction<Schema>) =>
  trx.selectFrom('aanbieding').select(['aanbieder', 'categorie', 'code']).where('aanvraag', '=', 'A-M0118').execute();
const jeugd = (trx: Transaction<Schema>) =>
  trx.selectFrom('jeugdaanbieding').select(['categorie', 'code']).where('aanvraag', '=', 'JA-0118').execute();

describe('migratie 0118: een aanbieding legt vast wie de hulp levert, met welk product', () => {
  it('een rij van vóór de migratie blijft staan en krijgt niets ingevuld; up kan nog een keer en verandert niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0119.down(trx);
      await m0118.down(trx);
      await m0118.down(trx);
      await aangebodenZonderAanbod(trx);
      for (let keer = 0; keer < 2; keer += 1) {
        await m0118.up(trx);
        expect(await wmo(trx)).toEqual([{ aanbieder: null, categorie: null, code: null }]);
        expect(await jeugd(trx)).toEqual([{ categorie: null, code: null }]);
      }
    });
  });

  it('een half vastgelegd aanbod of een onbekende aanbieder weigert de database', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aangebodenZonderAanbod(trx);
      const zetWmo = (aanbieder: string | null, code: string | null) => () =>
        sql`update aanbieding set aanbieder = ${aanbieder}, categorie = '02', code = ${code} where aanvraag = 'A-M0118'`.execute(
          trx,
        );
      const zetJeugd = (code: string | null) => () =>
        sql`update jeugdaanbieding set categorie = '45', code = ${code} where aanvraag = 'JA-0118'`.execute(trx);

      expect(await foutVan(trx, zetWmo('aanbieder-vlietdorp', null))).toMatch(/aanbieding_aanbod_geldig/);
      expect(await foutVan(trx, zetWmo(null, 'VB01'))).toMatch(/aanbieding_aanbod_geldig/);
      expect(await foutVan(trx, zetWmo('aanbieder-onbekend', 'VB01'))).toMatch(/foreign key/);
      expect(await foutVan(trx, zetWmo('aanbieder-vlietdorp', 'VB01'))).toBe('');
      expect(await foutVan(trx, zetJeugd(null))).toMatch(/jeugdaanbieding_product_geldig/);
      expect(await foutVan(trx, zetJeugd('45A01'))).toBe('');
    });
  });

  it('alleen de app-rol leest en schrijft de nieuwe kolommen, en ze wijzigt ze niet', async () => {
    const { rows } = await sql<{ recht: string }>`
      select distinct rol || ' ' || lower(p) as recht
      from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
        unnest(array['SELECT', 'INSERT', 'UPDATE']) p,
        (values ('aanbieding', 'aanbieder'), ('aanbieding', 'categorie'), ('aanbieding', 'code'),
          ('jeugdaanbieding', 'categorie'), ('jeugdaanbieding', 'code')) k (tabel, kolom)
      where has_column_privilege(rol || '_vlietdorp', k.tabel, k.kolom, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(['app insert', 'app select']);
  });
});
