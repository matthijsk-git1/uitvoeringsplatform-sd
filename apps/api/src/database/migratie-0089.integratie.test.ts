import { randomUUID } from 'node:crypto';
import { type Insertable, type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { LEEFVORMEN, REDENEN_BUITEN_DE_ROUTE } from '../inkomen/domain/route.js';
import { haalNieuweParametersWeg } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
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
import type { InkomensaanvraagTabel, InkomensfeitTabel, InkomensrekeningTabel, Schema } from './schema.js';

// Migratie 0089 (R-060 en R-062 van inkomen; ADR-0047, ADR-0050): de aanvraag, de feiten en het rekeningnummer. Als beheerrol in een transactie
// die altijd teruggaat (LES-0011).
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
      await werk(trx, await zetKlaar(trx));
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

const NU = '2027-02-08T09:15:00Z';
const VASTGELEGD = { herkomst: 'inwoner', vastgelegd_door: 'proef', vastgelegd_op: NU };

const rij = (run: string): Insertable<InkomensaanvraagTabel> => ({
  id: `IA-${run}`,
  team: `inkomen-${run}`,
  weg: 'portaal',
  kostensoort: 'eigen bijdrage rechtsbijstand',
  ontvangen_op: NU,
  datum_van_ontvangst: '2027-02-08',
  persoon: `p-${run}`,
  koppelgrond: 'gelijk BSN',
  koppelherkomst: `h-${run}`,
  buiten_de_route: [],
  instemming_portaal_op: null,
});

/** Een aanvraag van een verzonnen inwoner zonder BSN, in een eigen team. Geeft het kenmerk van deze proef. */
async function zetKlaar(trx: Transaction<Schema>): Promise<string> {
  const run = randomUUID();
  await trx
    .insertInto('team')
    .values({ id: `inkomen-${run}`, naam: 'Proef Inkomen', domein: 'inkomen' })
    .execute();
  await sql`insert into herkomst (id, soort) values (${`h-${run}`}, 'brp')`.execute(trx);
  await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst)
    values (${`p-${run}`}, 'Nora', 'Synthetisch', '1992-06-15', ${`h-${run}`})`.execute(trx);
  await trx.insertInto('inkomensaanvraag').values(rij(run)).execute();
  return run;
}

const feit = (run: string, over: Partial<Insertable<InkomensfeitTabel>> = {}): Insertable<InkomensfeitTabel> => ({
  aanvraag: `IA-${run}`,
  volgnummer: 1,
  soort: 'inkomen',
  bedrag: 100,
  getoonde_grens: null,
  leefvorm: null,
  geldt_vanaf: '2027-01-01',
  bekend_op: '2027-02-08',
  vervangt: null,
  ...VASTGELEGD,
  ...over,
});
const voegFeitToe = (trx: Transaction<Schema>, run: string, over: Partial<Insertable<InkomensfeitTabel>> = {}) =>
  trx.insertInto('inkomensfeit').values(feit(run, over)).execute();

describe('migratie 0089: de aanvraag bijzondere bijstand', () => {
  it('kent dezelfde redenen en leefvormen als de code', async () => {
    await inTransactie(async (trx, run) => {
      const met = (redenen: string[]) =>
        trx
          .insertInto('inkomensaanvraag')
          .values({ ...rij(run), id: `IA-2-${run}`, buiten_de_route: redenen })
          .execute();
      // `kantoor vraagt betaling` komt alleen van papier (migratie 0137). De laatste twee volgen uit de feiten en staan nooit bij de aanvraag (R-098).
      const ergensAnders = ['kantoor vraagt betaling', 'leefvorm past niet bij partner', 'partner stemt niet in'];
      const vanHetPortaal = REDENEN_BUITEN_DE_ROUTE.filter((reden) => !ergensAnders.includes(reden));
      expect(await fout(trx, () => met(vanHetPortaal))).toBe('');
      expect(await fout(trx, () => met(['iets anders']))).toContain('inkomensaanvraag_buiten_de_route_geldig');
      for (const leefvorm of LEEFVORMEN) {
        expect(await fout(trx, () => voegFeitToe(trx, run, { soort: 'leefvorm', bedrag: null, leefvorm }))).toBe('');
      }
    });
  });

  it('geeft elke aanvraag een eigen zaaknummer uit de gedeelde reeks', async () => {
    await inTransactie(async (trx, run) => {
      const { zaaknummer } = await trx
        .selectFrom('inkomensaanvraag')
        .select('zaaknummer')
        .where('id', '=', `IA-${run}`)
        .executeTakeFirstOrThrow();
      expect(zaaknummer).toMatch(/^\d{4}-\d{6,}$/);
      expect(
        await fout(trx, () =>
          trx
            .insertInto('inkomensaanvraag')
            .values({ ...rij(run), id: `IA-2-${run}`, zaaknummer })
            .execute(),
        ),
      ).toContain('inkomensaanvraag_zaaknummer_uniek');
    });
  });

  it.each<[string, Partial<Insertable<InkomensaanvraagTabel>>, string]>([
    ['een andere dag dan die van het tijdstip', { datum_van_ontvangst: '2027-02-09' }, 'datum_klopt'],
    ['een andere kostensoort', { kostensoort: 'huur' }, 'kostensoort_geldig'],
    ['een aanvraag zonder koppeling op BSN', { koppelgrond: 'zonder BSN' }, 'koppelgrond_geldig'],
  ])('weigert %s', async (_, over, verwacht) => {
    await inTransactie(async (trx, run) => {
      expect(
        await fout(trx, () =>
          trx
            .insertInto('inkomensaanvraag')
            .values({ ...rij(run), id: `IA-2-${run}`, ...over })
            .execute(),
        ),
      ).toContain(`inkomensaanvraag_${verwacht}`);
    });
  });

  it.each<[string, Partial<Insertable<InkomensfeitTabel>>, string]>([
    ['een inkomen zonder bedrag', { bedrag: null }, 'waarde_geldig'],
    ['een inkomen met een leefvorm', { leefvorm: 'alleen' }, 'waarde_geldig'],
    ['een onbekende soort', { soort: 'teruggave' }, 'waarde_geldig'],
    ['vermogen zonder de getoonde grens', { soort: 'vermogen' }, 'waarde_geldig'],
    ['een vermogen onder de grens (V-I1, punt 6)', { soort: 'vermogen', getoonde_grens: 100 }, 'waarde_geldig'],
    ['iets wat morgen pas bekend is', { bekend_op: '2027-02-09' }, 'bekend_niet_later'],
  ])('weigert %s', async (_, over, verwacht) => {
    await inTransactie(async (trx, run) => {
      expect(await fout(trx, () => voegFeitToe(trx, run, over))).toContain(`inkomensfeit_${verwacht}`);
    });
  });

  it('een correctie hoort bij een eerder feit van dezelfde soort, en vervangt het één keer', async () => {
    await inTransactie(async (trx, run) => {
      const leefvorm = { soort: 'leefvorm', bedrag: null, leefvorm: 'alleen' };
      await voegFeitToe(trx, run);
      await voegFeitToe(trx, run, { ...leefvorm, volgnummer: 2 });
      expect(await fout(trx, () => voegFeitToe(trx, run, { volgnummer: 3, vervangt: 2 }))).toContain('dezelfde_soort');
      expect(await fout(trx, () => voegFeitToe(trx, run, { volgnummer: 3, vervangt: 3 }))).toContain('vervangt_eerder');
      await voegFeitToe(trx, run, { volgnummer: 3, vervangt: 1 });
      expect(await fout(trx, () => voegFeitToe(trx, run, { volgnummer: 4, vervangt: 1 }))).toContain(
        'een_keer_vervangen',
      );
      expect(await fout(trx, () => voegFeitToe(trx, run, { volgnummer: 4, vervangt: 3 }))).toBe('');
    });
  });

  it('een rekeningnummer heeft de vorm van een IBAN', async () => {
    await inTransactie(async (trx, run) => {
      const zet = (rekeningnummer: string) => {
        const waarden: Insertable<InkomensrekeningTabel> = {
          aanvraag: `IA-${run}`,
          volgnummer: 1,
          rekeningnummer,
          ...VASTGELEGD,
        };
        return trx.insertInto('inkomensrekening').values(waarden).execute();
      };
      expect(await fout(trx, () => zet('NL91ABNA0417164300'))).toBe('');
      expect(await fout(trx, () => zet('0417164300'))).toContain('inkomensrekening_nummer_geldig');
    });
  });

  it('alleen de rol van Inkomen leest en voegt toe; niemand wijzigt, alleen de vernietiger verwijdert', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p as recht
      from unnest(${sql.val([...DATABASEROLLEN])}::text[]) r,
        unnest(array['inkomensaanvraag', 'inkomensfeit', 'inkomensrekening']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p)
        or (p in ('SELECT', 'INSERT', 'UPDATE') and has_any_column_privilege(r || '_vlietdorp', t, p))
      order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'inkomen inkomensaanvraag INSERT',
      'inkomen inkomensaanvraag SELECT',
      'inkomen inkomensfeit INSERT',
      'inkomen inkomensfeit SELECT',
      'inkomen inkomensrekening INSERT',
      'inkomen inkomensrekening SELECT',
      'vernietiger inkomensaanvraag DELETE',
      'vernietiger inkomensaanvraag SELECT',
      'vernietiger inkomensfeit DELETE',
      'vernietiger inkomensfeit SELECT',
      'vernietiger inkomensrekening DELETE',
      'vernietiger inkomensrekening SELECT',
    ]);
    const kolommen = await sql<{ kolom: string }>`
      select c.relname || '.' || a.attname || ' ' || r as kolom
      from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped,
        unnest(array['vernietiger_vlietdorp', 'inkomen_vlietdorp']) r
      where c.relnamespace = 'public'::regnamespace
        and ((r like 'vernietiger%' and c.relname = 'inkomensaanvraag')
          or (r like 'inkomen%' and c.relname in ('team', 'gemeente_instelling')))
        and has_column_privilege(r, c.oid, a.attnum, 'SELECT')
      order by 1`.execute(db);
    expect(kolommen.rows.map((r) => r.kolom)).toEqual([
      'gemeente_instelling.inkomensteam inkomen_vlietdorp',
      'inkomensaanvraag.id vernietiger_vlietdorp',
      'inkomensaanvraag.koppelherkomst vernietiger_vlietdorp',
      'inkomensaanvraag.persoon vernietiger_vlietdorp',
      'inkomensaanvraag.team vernietiger_vlietdorp',
      'inkomensaanvraag.zaaknummer vernietiger_vlietdorp',
      'team.domein inkomen_vlietdorp',
      'team.id inkomen_vlietdorp',
      'team.naam inkomen_vlietdorp',
    ]);
  });

  it('up mag twee keer; down weigert zolang er een aanvraag is', async () => {
    await inTransactie(async (trx) => {
      await m0089.up(trx);
      expect(await fout(trx, () => m0089.down(trx))).toContain('de tabellen gaan niet weg');
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      await haalNieuweParametersWeg(trx);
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
      await m0089.down(trx);
      await m0089.up(trx);
      expect(await trx.selectFrom('inkomensaanvraag').select('id').execute()).toEqual([]);
    });
  });
});
