import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import { maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0066 from './migraties/0066-aanbieding-op-inrichting.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0066 (R-028 van wmo-aanvraag en R-043 van jeugd; ADR-0037, aanvulling 2026-12-24; AUD-016): wat er bij het aanbieden gold. Een rij van vóór
// de migratie, zoals uit een oudere back-up, zegt dat ze het niet weet; up is herhaalbaar en down kan terug (LES-0014). Als beheerrol in een
// transactie die altijd teruggaat (LES-0011).
const configuratie = leesConfiguratie(process.env);
const beheer = leesBeheerConfiguratie(process.env);

let db: Kysely<Schema>;

beforeAll(() => {
  const vlietdorp = configuratie.gemeenten.find((g) => g.gemeente === 'vlietdorp');
  if (!vlietdorp) throw new Error('Geen verbinding voor vlietdorp');
  db = maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: vlietdorp.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    vlietdorp.gemeente,
  );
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
async function aangebodenZonderInrichting(trx: Transaction<Schema>): Promise<void> {
  await sql`insert into melding (id, meldingsdatum, team) values ('M-M0066', '2027-01-11', 'standaard')`.execute(trx);
  await sql`insert into aanvraag (id, melding, voorziening, aanvraagdatum, weg, ontvangen_op)
    values ('A-M0066', 'M-M0066', 'begeleiding', '2027-02-08', 'portaal', '2027-02-08T09:15:00Z')`.execute(trx);
  await sql`insert into conceptbeschikking (aanvraag, volgnummer, opgeslagen_door, opgeslagen_op)
    values ('A-M0066', 1, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);
  await sql`insert into aanbieding (aanvraag, volgnummer, verslagversie, aangeboden_door, aangeboden_op)
    values ('A-M0066', 1, 0, 'C-15', '2027-02-09T09:00:00Z')`.execute(trx);

  await zetJeugdaanvraagKlaar(trx, '0066');
  await sql`insert into jeugdbeoordeling (aanvraag, versie, hulpvraag, problemen, nodige_hulp, eigen_mogelijkheden, andere_wet,
      betrokkenheid_kind, verantwoordelijke, actor, tijdstip)
    values ('JA-0066', 1, 'x', 'x', 'x', 'x', 'x', 'x', 'jeugdprofessional', 'u-proef', '2027-02-09T09:00:00Z')`.execute(
    trx,
  );
  await sql`insert into jeugdbesluitconcept (aanvraag, versie, actor, tijdstip)
    values ('JA-0066', 1, 'u-proef', '2027-02-09T09:00:00Z')`.execute(trx);
  await sql`insert into jeugdaanbieding (aanvraag, concept, beoordeling, actor, tijdstip)
    values ('JA-0066', 1, 1, 'u-proef', '2027-02-09T09:00:00Z')`.execute(trx);
}

const wmo = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('aanbieding')
    .select(['toets', 'functie', 'mandaatbesluit'])
    .where('aanvraag', '=', 'A-M0066')
    .execute();
const jeugd = (trx: Transaction<Schema>) =>
  trx
    .selectFrom('jeugdaanbieding')
    .select(['ondertekening_vastgelegd', 'functie', 'mandaatbesluit'])
    .where('aanvraag', '=', 'JA-0066')
    .execute();

describe('migratie 0066: een aanbieding legt vast wat er in de gemeente gold', () => {
  it('een rij van vóór de migratie blijft staan en krijgt niets ingevuld; up kan nog een keer en verandert niets', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await m0117.down(trx);
      await m0066.down(trx);
      await aangebodenZonderInrichting(trx);
      for (let keer = 0; keer < 2; keer += 1) {
        await m0066.up(trx);
        expect(await wmo(trx)).toEqual([{ toets: null, functie: null, mandaatbesluit: null }]);
        expect(await jeugd(trx)).toEqual([{ ondertekening_vastgelegd: false, functie: null, mandaatbesluit: null }]);
      }
    });
  });

  it('een functie zonder dat bekend is wat er gold, of een onbekende toets, weigert de database; niet ingesteld mag', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await aangebodenZonderInrichting(trx);
      const zetWmo = (toets: string | null, functie: string | null) => () =>
        sql`update aanbieding set toets = ${toets}, functie = ${functie} where aanvraag = 'A-M0066'`.execute(trx);
      const zetJeugd = (vastgelegd: boolean, functie: string | null) => () =>
        sql`update jeugdaanbieding set ondertekening_vastgelegd = ${vastgelegd}, functie = ${functie}
          where aanvraag = 'JA-0066'`.execute(trx);

      expect(await foutVan(trx, zetWmo(null, 'teammanager'))).toMatch(/aanbieding_inrichting_geldig/);
      expect(await foutVan(trx, zetWmo('soms', null))).toMatch(/aanbieding_inrichting_geldig/);
      expect(await foutVan(trx, zetWmo('altijd', null))).toBe('');
      expect(await foutVan(trx, zetJeugd(false, 'teammanager'))).toMatch(/jeugdaanbieding_ondertekening_geldig/);
      expect(await foutVan(trx, zetJeugd(true, null))).toBe('');
    });
  });

  it('alleen de app-rol leest en schrijft de nieuwe kolommen, en ze wijzigt ze niet', async () => {
    const { rows } = await sql<{ recht: string }>`
      select distinct rol || ' ' || lower(p) as recht
      from unnest(array['app', 'kennisgever', 'ketenverzender', 'teambeheer', 'vernietiger']) rol,
        unnest(array['SELECT', 'INSERT', 'UPDATE']) p,
        (values ('aanbieding', 'toets'), ('aanbieding', 'functie'), ('aanbieding', 'mandaatbesluit'),
          ('jeugdaanbieding', 'ondertekening_vastgelegd'), ('jeugdaanbieding', 'functie'),
          ('jeugdaanbieding', 'mandaatbesluit')) k (tabel, kolom)
      where has_column_privilege(rol || '_vlietdorp', k.tabel, k.kolom, p)
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual(['app insert', 'app select']);
  });
});
