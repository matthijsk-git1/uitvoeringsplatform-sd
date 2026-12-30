import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { zetBijstandsaanvraagKlaar } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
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

// Migratie 0097 (R-068 van inkomen; ADR-0047): een besluit vaststellen of terugsturen. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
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

const stelVast = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensbesluit')
    .values({
      aanvraag,
      volgnummer: 1,
      vorig: null,
      versie: 1,
      soort: 'toekenning',
      bedrag: 4_996,
      kenmerk: 'B-2027-999001',
      dagtekening: '2027-03-01',
      tekst: '{"synthetisch": true}',
      vastgesteld_door: 'u-ines',
      vastgesteld_op: TIJDSTIP,
      programmaversie: 'proefversie',
      rol: 'inkomensbesluitvormer',
      ...anders,
    })
    .execute();
const stuurTerug = (trx: Transaction<Schema>, aanvraag: string, anders: object = {}) =>
  trx
    .insertInto('inkomensterugsturing')
    .values({ aanvraag, volgnummer: 1, versie: 1, reden: 'Reden', actor: 'u-ines', tijdstip: TIJDSTIP, ...anders })
    .execute();

/** Een aanvraag waarvan versie 1 ter vaststelling ligt. */
const metAanbieding = (werk: (trx: Transaction<Schema>, aanvraag: string) => Promise<void>) =>
  inTransactie(async (trx, aanvraag) => {
    await zetOnderbouwing(trx, aanvraag);
    await schrijf(trx, aanvraag);
    await biedAan(trx, aanvraag);
    await werk(trx, aanvraag);
  });

describe('migratie 0097: een besluit over bijzondere bijstand vaststellen', () => {
  it('het besluit is precies wat er is aangeboden, één keer, met een eigen kenmerk', async () => {
    await metAanbieding(async (trx, aanvraag) => {
      const poging = (anders: object) => fout(trx, () => stelVast(trx, aanvraag, anders));
      expect(await poging({ bedrag: 5_000 })).toContain('wijkt af van wat er is aangeboden');
      expect(await poging({ soort: 'afwijzing', bedrag: null })).toContain('wijkt af van wat er is aangeboden');
      expect(await poging({ versie: 2 })).toContain('wijkt af van wat er is aangeboden');
      expect(await poging({ kenmerk: '2027-000001' })).toContain('kenmerk_geldig');
      expect(await poging({ rol: 'inkomensconsulent' })).toContain('rol_geldig');
      expect(await poging({ vorig: 1 })).toContain('reeks_sluit_aan');
      // Opgeslagen, maar niet aangeboden.
      await schrijf(trx, aanvraag, { versie: 2 });
      expect(await poging({ versie: 2 })).toContain('is_aangeboden');
      await stelVast(trx, aanvraag);
      expect(await poging({ kenmerk: 'B-2027-999002' })).toContain('inkomensbesluit_pkey');
    });
  });

  it('IN-E1: wie iets voorbereidde, stelt niet vast', async () => {
    await metAanbieding(async (trx, aanvraag) => {
      const poging = (wie: string) => fout(trx, () => stelVast(trx, aanvraag, { vastgesteld_door: wie }));
      expect(await poging('u-ivo')).toContain('wie voorbereidde, stelt niet vast');
      expect(await poging('u-imre')).toBe('');
      const leeg = { bedrag: null, getoonde_grens: null, leefvorm: null, vervangt: null };
      const wanneer = { geldt_vanaf: '2027-01-01', bekend_op: '2027-02-08', vastgelegd_op: TIJDSTIP };
      await trx
        .insertInto('inkomensfeit')
        .values({
          ...leeg,
          ...wanneer,
          aanvraag,
          volgnummer: 4,
          soort: 'eigen bijdrage',
          bedrag: 19_600,
          herkomst: 'medewerker',
          vastgelegd_door: 'u-imre',
        })
        .execute();
      expect(await poging('u-imre')).toContain('wie voorbereidde, stelt niet vast');
    });
  });

  it('terugsturen gaat over een aangeboden versie, met een reden; daarna is ze niet meer vast te stellen', async () => {
    await metAanbieding(async (trx, aanvraag) => {
      const poging = (anders: object) => fout(trx, () => stuurTerug(trx, aanvraag, anders));
      expect(await poging({ reden: ' ' })).toContain('reden_geldig');
      expect(await poging({ versie: 2 })).toContain('is_aangeboden');
      await stuurTerug(trx, aanvraag);
      expect(await poging({})).toContain('inkomensterugsturing_pkey');
      expect(await fout(trx, () => stelVast(trx, aanvraag))).toContain('deze versie is teruggestuurd');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe en gebruikt de reeks; niemand wijzigt, alleen de vernietiger verwijdert (ADR-0050)', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensbesluit', 'inkomensterugsturing']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p)
      union all
      select r || ' reeks ' || p from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r, unnest(array['USAGE', 'SELECT', 'UPDATE']) p
      where has_sequence_privilege(r || '_vlietdorp', 'inkomensbesluitkenmerk_reeks', p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensbesluit INSERT',
      'inkomen inkomensbesluit SELECT',
      'inkomen inkomensterugsturing INSERT',
      'inkomen inkomensterugsturing SELECT',
      'inkomen reeks USAGE',
      'vernietiger inkomensbesluit DELETE',
      'vernietiger inkomensterugsturing DELETE',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een besluit of een terugsturing is', async () => {
    await inTransactie(async (trx) => {
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, randomUUID());
      await zetOnderbouwing(trx, aanvraag);
      await schrijf(trx, aanvraag);
      await biedAan(trx, aanvraag);
      await stelVast(trx, aanvraag);
      await m0097.up(trx);
      expect(await fout(trx, () => m0097.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensbesluit cascade`.execute(trx);
      await stuurTerug(trx, aanvraag);
      expect(await fout(trx, () => m0097.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensterugsturing`.execute(trx);
      // Migratie 0098 en 0099 wijzen ernaar.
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
      await m0097.down(trx);
      await m0097.up(trx);
      await stelVast(trx, aanvraag);
    });
  });
});
