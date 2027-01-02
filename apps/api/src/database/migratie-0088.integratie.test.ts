import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DATABASEROLLEN } from '../gemeente/configuratie.js';
import { parameterfout, PARAMETERNAMEN, PARAMETERS, type Parameternaam } from '../inkomen/domain/parameters.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { beleidsvoorstellenTerug } from '../testhulp/beleid.testhulp.js';
import * as m0088 from './migraties/0088-parameter.js';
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
import * as m0111 from './migraties/0111-inkomensbedragen-bekijken.js';
import * as m0112 from './migraties/0112-betaling-buiten-het-systeem.js';
import * as m0115 from './migraties/0115-verzenddag-verbeteren.js';
import * as m0116 from './migraties/0116-stuk-na-het-besluit.js';
import * as m0117 from './migraties/0117-ondertekening-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0088 (R-065 en R-066 van inkomen; ADR-0048): bedragen en percentages die nooit veranderen. Als beheerrol in een transactie die
// altijd teruggaat (LES-0011); `set local role` geeft de rechten van de andere rol. De periodes liggen in 1990, naast alles wat er staat.
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await werk(trx);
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

const RIJ = {
  naam: 'norm alleenstaande',
  niveau: 'landelijk',
  eenheid: 'centen',
  waarde: 144_805,
  geldt_van: '1990-01-01',
  geldt_tot_en_met: '1990-06-30',
  bron: 'proef',
};
const voegToe = (trx: Transaction<Schema>, over: Partial<typeof RIJ> = {}) =>
  trx
    .insertInto('parameter')
    .values({ ...RIJ, ...over })
    .returning(['id', 'geregistreerd_op'])
    .executeTakeFirstOrThrow();

describe('migratie 0088: de bedragen van Inkomen', () => {
  it('kent dezelfde namen als de code, elk bij één niveau en één eenheid', async () => {
    await inTransactie(async (trx) => {
      for (const naam of PARAMETERNAMEN) {
        const { niveau, eenheid } = PARAMETERS[naam];
        const ander = niveau === 'landelijk' ? 'gemeente' : 'landelijk';
        expect(await fout(trx, () => voegToe(trx, { naam, niveau, eenheid, waarde: 1 }))).toBe('');
        expect(await fout(trx, () => voegToe(trx, { naam, niveau: ander, eenheid, waarde: 1 }))).toContain(
          'parameter_soort_geldig',
        );
      }
      expect(await fout(trx, () => voegToe(trx, { naam: 'norm samenwonenden' }))).toContain('parameter_soort_geldig');
    });
  });

  it.each<[Parameternaam, number]>([
    ['norm alleenstaande', -1],
    ['norm alleenstaande', 0],
    ['vrijgesteld percentage', 100_000],
    ['vrijgesteld percentage', 100_001],
    ['draagkrachtpercentage', 10_000],
    ['draagkrachtpercentage', 10_001],
    ['draagkrachtperiode', 0],
    ['draagkrachtperiode', 60],
    ['draagkrachtperiode', 61],
    ['drempelbedrag toepassen', 2],
  ])('weigert dezelfde waarden als de code: %s %d', async (naam, waarde) => {
    await inTransactie(async (trx) => {
      const { niveau, eenheid } = PARAMETERS[naam];
      const melding = await fout(trx, () => voegToe(trx, { naam, niveau, eenheid, waarde }));
      expect(melding.includes('parameter_waarde_geldig')).toBe(parameterfout(naam, waarde) !== null);
    });
  });

  it('een periode eindigt niet vóór haar begin, en een rij heeft altijd een bron', async () => {
    await inTransactie(async (trx) => {
      expect(await fout(trx, () => voegToe(trx, { geldt_tot_en_met: '1989-12-31' }))).toContain(
        'parameter_periode_geldig',
      );
      expect(await fout(trx, () => voegToe(trx, { bron: ' ' }))).toContain('parameter_bron_gevuld');
    });
  });

  it('een correctie is een nieuwe rij; ook de beheerrol wijzigt of verwijdert niets', async () => {
    await inTransactie(async (trx) => {
      const { id } = await voegToe(trx);
      for (const opdracht of [
        sql`update parameter set waarde = 1 where id = ${id}`,
        sql`delete from parameter where id = ${id}`,
      ]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('een correctie is een nieuwe rij');
      }
      expect(await fout(trx, () => sql`truncate parameter cascade`.execute(trx))).toContain(
        'laat geen geschiedenis na',
      );
      await sql`select pg_sleep(0.005)`.execute(trx);
      expect(await fout(trx, () => voegToe(trx, { waarde: 145_005 }))).toBe('');
    });
  });

  it('twee rijen voor dezelfde periode met hetzelfde tijdstip kunnen niet', async () => {
    await inTransactie(async (trx) => {
      const { geregistreerd_op } = await voegToe(trx);
      expect(
        await fout(trx, () =>
          sql`insert into parameter (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron, geregistreerd_op)
              values ('norm alleenstaande', 'landelijk', 'centen', 1, '1990-01-01', '1990-12-31', 'proef', ${geregistreerd_op})`.execute(
            trx,
          ),
        ),
      ).toContain('parameter_een_registratie');
    });
  });

  it('elke rij staat in de geschiedenis van de inrichting en in de audit, daar zonder het bedrag', async () => {
    await inTransactie(async (trx) => {
      const { id } = await voegToe(trx);
      const object = `norm alleenstaande/1990-01-01/${id}`;
      expect(
        await trx
          .selectFrom('inrichting_geschiedenis')
          .select(['soort', 'actortype', sql<number>`nieuw->'waarde'`.as('waarde')])
          .where('tabel', '=', 'parameter')
          .where('object', '=', object)
          .execute(),
      ).toEqual([{ soort: 'toevoegen', actortype: 'beheer', waarde: 144_805 }]);
      expect(
        await trx
          .selectFrom('audit')
          .select(['handeling', 'objecttype', 'doel'])
          .where('object_id', '=', object)
          .execute(),
      ).toEqual([{ handeling: 'toevoegen', objecttype: 'parameter', doel: 'inrichting beheren' }]);
    });
  });

  // Het beheer leest ze sinds migratie 0111, voor het scherm Inrichting (R-050).
  it('alleen Inkomen en het beheer lezen de bedragen, en geen enkele rol schrijft ze (V-I14)', async () => {
    const rechten = await db
      .selectNoFrom(
        DATABASEROLLEN.flatMap((rol) =>
          (['select', 'insert', 'update', 'delete'] as const).map((recht) =>
            sql<boolean>`has_table_privilege(${`${rol}_vlietdorp`}, 'parameter', ${recht})`.as(`${rol} ${recht}`),
          ),
        ),
      )
      .executeTakeFirstOrThrow();
    expect(Object.keys(rechten).filter((r) => (rechten as Record<string, boolean>)[r])).toEqual([
      'teambeheer select',
      'inkomen select',
    ]);
  });

  it('nog een keer uitvoeren verandert niets; terug laat de geschiedenis staan, en daarna kan het opnieuw', async () => {
    await inTransactie(async (trx) => {
      // Migratie 0088 kent de tabellen van migratie 0117, 0121, 0122 en 0126 niet, ook niet in de geschiedenis. Die groeit alleen; deze test gaat altijd terug.
      await beleidsvoorstellenTerug(trx);
      await m0117.down(trx);
      await sql`set local session_replication_role = replica`.execute(trx);
      await sql`delete from inrichting_geschiedenis where tabel in ('ondertekening', 'signaalgrens', 'controle', 'wijkteam')`.execute(
        trx,
      );
      await sql`set local session_replication_role = origin`.execute(trx);
      await m0088.up(trx);
      const { id } = await voegToe(trx);
      await m0088.up(trx);
      expect(await trx.selectFrom('parameter').select('waarde').where('id', '=', id).execute()).toEqual([
        { waarde: 144_805 },
      ]);
      // Een berekening wijst naar haar parameters (migratie 0094).
      await sql`truncate inkomensaanvraag, draagkrachtperiode, betaalopdracht cascade`.execute(trx);
      await m0116.down(trx);
      await m0115.down(trx);
      await m0112.down(trx);
      await m0111.down(trx);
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
      await m0088.down(trx);
      await m0088.up(trx);
      expect(await trx.selectFrom('parameter').select('id').execute()).toEqual([]);
      const over = trx.selectFrom('inrichting_geschiedenis').select('soort').where('tabel', '=', 'parameter');
      expect(await over.where('object', '=', `norm alleenstaande/1990-01-01/${id}`).execute()).toEqual([
        { soort: 'toevoegen' },
      ]);
    });
  });
});
