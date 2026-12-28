import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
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

// Migratie 0096 (R-068 van inkomen; ADR-0047): een besluit voorbereiden en aanbieden. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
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

const TIJDSTIP = '2027-02-22T10:00:00Z';

/** Eén beoordeling en één berekening, om een besluit op te laten rusten. */
async function zetOnderbouwing(trx: Transaction<Schema>, aanvraag: string): Promise<void> {
  await trx
    .insertInto('inkomensbeoordeling')
    .values({
      aanvraag,
      versie: 1,
      kosten_toelichting: '',
      noodzaak_toelichting: '',
      omstandigheden_toelichting: '',
      uitzondering_toelichting: '',
      actor: 'u-ivo',
      tijdstip: TIJDSTIP,
    })
    .execute();
  await trx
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
      tijdstip: TIJDSTIP,
    })
    .execute();
}

const schrijf = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbesluitconcept')
    .values({
      aanvraag,
      volgnummer: 1,
      versie: 1,
      soort: 'toekenning',
      bedrag: 4_996,
      grond: null,
      beoordeling: 1,
      berekening: 1,
      feit: 3,
      weigert_om_drempel: null,
      afwijking_reden: null,
      motivering: 'Synthetische motivering',
      actor: 'u-ivo',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();
const biedAan = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensaanbieding')
    .values({
      aanvraag,
      volgnummer: 1,
      versie: 1,
      functie: 'teammanager Inkomen',
      mandaatbesluit: 'Mandaatbesluit 2027 (synthetisch)',
      actor: 'u-ivo',
      tijdstip: TIJDSTIP,
      ...anders,
    })
    .execute();

describe('migratie 0096: een besluit over bijzondere bijstand voorbereiden', () => {
  it('een toekenning heeft een bedrag en een berekening; een afwijzing een grond die erbij past', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await zetOnderbouwing(trx, aanvraag);
      await schrijf(trx, aanvraag);
      expect(await fout(trx, () => schrijf(trx, aanvraag))).toContain('inkomensbesluitconcept_pkey');
      const tweede = (anders: object) => fout(trx, () => schrijf(trx, aanvraag, { versie: 2, ...anders }));
      expect(await tweede({ afwijking_reden: 'Onevenredig' })).toBe('');
      expect(await tweede({ afwijking_reden: ' ' })).toContain('tekst_geldig');
      expect(await tweede({ motivering: 'x'.repeat(10_001) })).toContain('tekst_geldig');
      for (const past of [{ bedrag: 0 }, { bedrag: null }, { berekening: null }, { grond: 'draagkracht' }]) {
        expect(await tweede(past)).toContain('soort_geldig');
      }
      const af = { soort: 'afwijzing', bedrag: null };
      for (const grond of ['draagkracht', 'drempelbedrag']) {
        expect(await tweede({ ...af, grond })).toBe('');
        expect(await tweede({ ...af, grond, berekening: null })).toContain('soort_geldig');
      }
      for (const grond of ['kosten', 'noodzaak', 'omstandigheden', 'te laat']) {
        expect(await tweede({ ...af, grond, berekening: null })).toBe('');
        expect(await tweede({ ...af, grond })).toContain('soort_geldig');
      }
      expect(await tweede({ ...af, grond: null, berekening: null })).toContain('soort_geldig');
      expect(await tweede({ ...af, grond: 'iets anders', berekening: null })).toContain('soort_geldig');
      expect(await tweede({ soort: 'intrekking' })).toContain('soort_geldig');
    });
  });

  it('een versie rust op gegevens van dezelfde aanvraag, en alleen een versie die er is wordt één keer aangeboden', async () => {
    await inTransactie(async (trx, aanvraag) => {
      await zetOnderbouwing(trx, aanvraag);
      expect(await fout(trx, () => schrijf(trx, aanvraag, { beoordeling: 2 }))).toContain('bij_beoordeling');
      expect(await fout(trx, () => schrijf(trx, aanvraag, { berekening: 2 }))).toContain('bij_berekening');
      expect(await fout(trx, () => schrijf(trx, aanvraag, { feit: 4 }))).toContain('bij_feit');
      expect(await fout(trx, () => biedAan(trx, aanvraag))).toContain('bij_concept');
      await schrijf(trx, aanvraag);
      await biedAan(trx, aanvraag);
      expect(await fout(trx, () => biedAan(trx, aanvraag))).toContain('inkomensaanbieding_pkey');
    });
  });

  it('de functie en het mandaatbesluit zijn leeg of gevuld, nooit alleen spaties', async () => {
    await inTransactie(async (trx) => {
      // Sinds migratie 0117 staan ze in `ondertekening`.
      await m0117.down(trx);
      const zet = (functie: string | null, mandaatbesluit: string | null) =>
        fout(trx, () =>
          sql`update gemeente_instelling set inkomen_functie = ${functie}, inkomen_mandaatbesluit = ${mandaatbesluit}`.execute(
            trx,
          ),
        );
      expect(await zet(null, null)).toBe('');
      expect(await zet(' ', null)).toContain('inkomen_functie_gevuld');
      expect(await zet(null, '')).toContain('inkomen_mandaatbesluit_gevuld');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert (ADR-0050)', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensbesluitconcept', 'inkomensaanbieding']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensaanbieding INSERT',
      'inkomen inkomensaanbieding SELECT',
      'inkomen inkomensbesluitconcept INSERT',
      'inkomen inkomensbesluitconcept SELECT',
      'vernietiger inkomensaanbieding DELETE',
      'vernietiger inkomensbesluitconcept DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een besluit is voorbereid', async () => {
    await inTransactie(async (trx) => {
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await zetOnderbouwing(trx, aanvraag);
      await schrijf(trx, aanvraag);
      await m0096.up(trx);
      expect(await fout(trx, () => m0096.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensbesluitconcept cascade`.execute(trx);
      // Migratie 0097 wijst ernaar.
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
      await m0096.down(trx);
      await m0096.up(trx);
      await schrijf(trx, aanvraag);
    });
  });
});
