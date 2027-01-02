import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { ANTWOORDEN } from '../inkomen/domain/beoordeling.js';
import { TOEVOEGINGSOORTEN } from '../inkomen/domain/raadsbesluit.js';
import { haalNieuweParametersWeg, zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0093 from './migraties/0093-inkomen-beoordelen.js';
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

// Migratie 0093 (R-060, R-063 en R-064 van inkomen; ADR-0047, ADR-0048): beoordelen. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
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

const LEEG = {
  versie: 1,
  kosten: null,
  kosten_toelichting: '',
  noodzaak: null,
  noodzaak_toelichting: '',
  omstandigheden: null,
  omstandigheden_toelichting: '',
  uitzondering: null,
  uitzondering_toelichting: '',
  actor: 'u-ivo',
  tijdstip: '2027-02-22T10:00:00Z',
};
type Beoordelingsrij = Omit<typeof LEEG, 'kosten' | 'noodzaak' | 'omstandigheden' | 'uitzondering'> &
  Record<'kosten' | 'noodzaak' | 'omstandigheden' | 'uitzondering', string | null>;

const beoordeel = (trx: Transaction<Schema>, aanvraag: string, anders: Partial<Beoordelingsrij> = {}) =>
  trx
    .insertInto('inkomensbeoordeling')
    .values({ aanvraag, ...LEEG, ...anders })
    .execute();

const feit = (trx: Transaction<Schema>, aanvraag: string, volgnummer: number, soort: string, anders: object = {}) =>
  trx
    .insertInto('inkomensfeit')
    .values({
      aanvraag,
      volgnummer,
      soort,
      bedrag: 19_600,
      getoonde_grens: null,
      leefvorm: null,
      geldt_vanaf: '2027-02-01',
      bekend_op: '2027-02-22',
      vervangt: null,
      herkomst: 'medewerker',
      vastgelegd_door: 'u-ivo',
      vastgelegd_op: '2027-02-22T10:00:00Z',
      ...anders,
    })
    .execute();

const raadsbesluit = (trx: Transaction<Schema>, aanvraag: string, volgnummer: number, anders: object = {}) =>
  trx
    .insertInto('inkomensraadsbesluit')
    .values({
      aanvraag,
      volgnummer,
      datum: '2027-02-01',
      kenmerk: '4AB1234',
      toevoeging: 'gewone toevoeging',
      verlaging: true,
      ontvangen_door_advocaat: null,
      ...anders,
    })
    .execute();

describe('migratie 0093: een aanvraag bijzondere bijstand beoordelen', () => {
  it('de vragen in hun volgorde, een nee met een toelichting, en een versie maar één keer', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await beoordeel(trx, aanvraag);
      expect(await fout(trx, () => beoordeel(trx, aanvraag))).toContain('inkomensbeoordeling_pkey');
      const versie = (anders: Partial<Beoordelingsrij>) =>
        fout(trx, () => beoordeel(trx, aanvraag, { versie: 2, ...anders }));
      for (const antwoord of ANTWOORDEN)
        expect(await versie({ kosten: antwoord, kosten_toelichting: 'Synthetisch' })).toBe('');
      expect(await versie({ kosten: 'misschien' })).toContain('kosten_geldig');
      expect(await versie({ kosten: 'nee', kosten_toelichting: ' ' })).toContain('kosten_toelichting_geldig');
      expect(await versie({ noodzaak: 'ja' })).toContain('volgorde_geldig');
      expect(await versie({ kosten: 'nee', kosten_toelichting: 'x', noodzaak: 'ja' })).toContain('volgorde_geldig');
      expect(await versie({ kosten: 'ja', omstandigheden: 'ja' })).toContain('volgorde_geldig');
      expect(await versie({ kosten: 'ja', noodzaak: 'ja', omstandigheden: 'ja' })).toBe('');
      expect(await versie({ uitzondering: 'ja' })).toContain('uitzondering_met_toelichting');
      expect(await versie({ kosten: 'ja', kosten_toelichting: 'x'.repeat(4001) })).toContain('toelichting_geldig');
    });
  });

  it('een besluit van de Raad hoort bij een feit met de eigen bijdrage', async () => {
    await inTransactie(async (trx, aanvraag) => {
      expect(await fout(trx, () => raadsbesluit(trx, aanvraag, 1))).toContain('bij_de_eigen_bijdrage');
      await feit(trx, aanvraag, 4, 'eigen bijdrage');
      const met = (anders: object) => fout(trx, () => raadsbesluit(trx, aanvraag, 4, anders));
      for (const toevoeging of TOEVOEGINGSOORTEN) expect(await met({ toevoeging })).toBe('');
      expect(await met({ toevoeging: 'iets anders' })).toContain('toevoeging_geldig');
      expect(await met({ kenmerk: ' ' })).toContain('kenmerk_geldig');
      expect(await met({ kenmerk: 'x'.repeat(41) })).toContain('kenmerk_geldig');
      expect(await met({ ontvangen_door_advocaat: '2027-01-31' })).toContain('ontvangen_geldig');
    });
  });

  it('alleen een inkomen kan over drie maanden gaan', async () => {
    await inTransactie(async (trx, aanvraag) => {
      const over = { over_drie_maanden: true };
      expect(await fout(trx, () => feit(trx, aanvraag, 4, 'inkomen', over))).toBe('');
      expect(await fout(trx, () => feit(trx, aanvraag, 4, 'eigen bijdrage', over))).toContain(
        'over_drie_maanden_geldig',
      );
    });
  });

  it('alleen Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht
      from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensraadsbesluit', 'inkomensmelding', 'inkomensbeoordeling']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p)
        or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r || '_vlietdorp', t, p))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensbeoordeling INSERT',
      'inkomen inkomensbeoordeling SELECT',
      'inkomen inkomensmelding INSERT',
      'inkomen inkomensmelding SELECT',
      'inkomen inkomensraadsbesluit INSERT',
      'inkomen inkomensraadsbesluit SELECT',
      'vernietiger inkomensbeoordeling DELETE',
      'vernietiger inkomensbeoordeling SELECT',
      'vernietiger inkomensmelding DELETE',
      'vernietiger inkomensmelding SELECT',
      'vernietiger inkomensraadsbesluit DELETE',
      'vernietiger inkomensraadsbesluit SELECT',
    ]);
  });

  it('de aanvraagtermijn is beleid van de gemeente, in maanden', async () => {
    await inTransactie(async (trx) => {
      const termijn = (niveau: string, eenheid: string) =>
        fout(trx, () =>
          sql`insert into parameter (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron)
            values ('aanvraagtermijn', ${niveau}, ${eenheid}, 3, '2097-01-01', '2097-12-31', 'beleid')`.execute(trx),
        );
      expect(await termijn('gemeente', 'maanden')).toBe('');
      expect(await termijn('landelijk', 'maanden')).toContain('parameter_soort_geldig');
      expect(await termijn('gemeente', 'centen')).toContain('parameter_soort_geldig');
    });
  });

  it('up mag twee keer; down weigert zolang er iets is beoordeeld, en mag daarna twee keer', async () => {
    await inTransactie(async (trx) => {
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      await haalNieuweParametersWeg(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await m0093.up(trx);
      await m0093.up(trx);
      await beoordeel(trx, aanvraag);
      expect(await fout(trx, () => m0093.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensbeoordeling cascade`.execute(trx);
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
      await m0093.down(trx);
      await m0093.down(trx);
      await m0093.up(trx);
      await beoordeel(trx, aanvraag);
    });
  });
});
