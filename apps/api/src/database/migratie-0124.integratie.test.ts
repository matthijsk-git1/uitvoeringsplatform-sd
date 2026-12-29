import { type Insertable, type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eersteDagVanDeMaand, PARAMETERS, type Parameternaam } from '../inkomen/domain/parameters.js';
import { type Kalenderdatum, plusDagen, plusMaanden } from '../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../klok.js';
import { beleidsvoorstellenTerug } from '../testhulp/beleid.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0124 from './migraties/0124-beleid-voorstellen.js';
import type { ParameterTabel, Schema, VoorstelTabel } from './schema.js';

// Migratie 0124 (R-080; ADR-0052, aanvulling 2026-12-29, deel 5): nieuw beleid voor bijzondere bijstand met een voorstel. Als beheerrol in een
// transactie die altijd teruggaat (LES-0011). Synthetisch.
const VANDAAG = vandaagInNederland();
const VAN = plusMaanden(eersteDagVanDeMaand(VANDAAG), 1);
const TOT = plusDagen(plusMaanden(VAN, 12), -1);
const BRON = 'Collegebesluit (synthetisch)';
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

async function fout(trx: Transaction<Schema>, stap: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const uitkomst = await stap().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return uitkomst;
}

const als = async (trx: Transaction<Schema>, actor: string, doel: string) => {
  await sql`reset role`.execute(trx);
  await sql`select set_config('uitvoeringsplatform.actor', ${actor}, true),
    set_config('uitvoeringsplatform.doel', ${doel}, true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};
const alsBram = (trx: Transaction<Schema>) => als(trx, 'bram-0124', 'inrichting beheren');
const alsGijs = (trx: Transaction<Schema>) => als(trx, 'gijs-0124', 'inrichting goedkeuren');
const alsBeheerrol = async (trx: Transaction<Schema>) => {
  await sql`reset role`.execute(trx);
  await sql`select set_config('uitvoeringsplatform.actor', '', true), set_config('uitvoeringsplatform.doel', '', true)`.execute(
    trx,
  );
};

type Voorstelrij = Insertable<VoorstelTabel>;
const stand = async (trx: Transaction<Schema>) => {
  const rij = await trx
    .selectFrom('parameter')
    .select((eb) => eb.fn.max('id').as('id'))
    .where('niveau', '=', 'gemeente')
    .executeTakeFirst();
  return rij?.id ?? '0';
};
const stelVoor = async (trx: Transaction<Schema>, anders: Partial<Voorstelrij> = {}) => {
  const { id } = await trx
    .insertInto('voorstel')
    .values({
      soort: 'beleid',
      geldt_van: VAN,
      geldt_tot_en_met: TOT,
      waarom: 'Synthetisch',
      bron: BRON,
      vrijgesteld_percentage: 11_000,
      draagkrachtpercentage: 4000,
      draagkrachtperiode: 12,
      drempelbedrag_toepassen: true,
      eigen_drempelbedrag: 5000,
      versie: await stand(trx),
      ...anders,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
};
const handelAf = (trx: Transaction<Schema>, voorstel: string, uitkomst = 'goedgekeurd', reden: string | null = null) =>
  trx.insertInto('voorstel_afhandeling').values({ voorstel, uitkomst, reden }).execute();

/** Wat er in `stelVoor` staat; er is geen aanvraagtermijn. */
const WAARDEN: readonly (readonly [Parameternaam, number | null])[] = [
  ['vrijgesteld percentage', 11_000],
  ['draagkrachtpercentage', 4000],
  ['draagkrachtperiode', 12],
  ['drempelbedrag toepassen', 1],
  ['eigen drempelbedrag', 5000],
  ['aanvraagtermijn', null],
];
const zet = (
  trx: Transaction<Schema>,
  [naam, waarde]: readonly [Parameternaam, number | null],
  anders: Partial<Insertable<ParameterTabel>> = {},
) =>
  trx
    .insertInto('parameter')
    .values({
      naam,
      niveau: PARAMETERS[naam].niveau,
      eenheid: PARAMETERS[naam].eenheid,
      waarde: waarde ?? 0,
      vervalt: waarde === null,
      geldt_van: VAN,
      geldt_tot_en_met: TOT,
      bron: BRON,
      ...anders,
    })
    .execute();
const PERCENTAGE = ['draagkrachtpercentage', 4000] as const;
const goedgekeurd = async (trx: Transaction<Schema>) => {
  await alsBram(trx);
  const voorstel = await stelVoor(trx);
  await alsGijs(trx);
  await handelAf(trx, voorstel);
  return voorstel;
};

describe('migratie 0124: nieuw beleid met een voorstel', () => {
  it('terug en op mogen twee keer; na terug voegt de gemeente geen beleid meer toe, en gaan de voorstellen erover weg', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      await stelVoor(trx);
      await alsBeheerrol(trx);
      await beleidsvoorstellenTerug(trx);
      await m0124.down(trx);
      expect(await trx.selectFrom('voorstel').select('id').where('soort', '=', 'beleid').execute()).toEqual([]);
      await alsBram(trx);
      const kaal = sql`insert into parameter (naam, niveau, eenheid, waarde, geldt_van, geldt_tot_en_met, bron)
        values ('draagkrachtperiode', 'gemeente', 'maanden', 12, ${VAN}, ${TOT}, ${BRON})`;
      expect(await fout(trx, () => kaal.execute(trx))).toContain('permission denied');
      await alsBeheerrol(trx);
      await m0124.up(trx);
      await m0124.up(trx);
      await alsBram(trx);
      expect(await stelVoor(trx)).not.toBe('');
    });
  });

  it('terug weigert zolang er een termijn is vervallen die anders weer zou gelden', async () => {
    await inTransactie(async (trx) => {
      await sql`alter table parameter disable trigger user`.execute(trx);
      await sql`delete from parameter where naam in ('aanvraagtermijn', 'eigen drempelbedrag')
        and not exists (select 1 from inkomensberekening_parameter b where b.parameter = parameter.id)`.execute(trx);
      await sql`alter table parameter enable trigger user`.execute(trx);
      await zet(trx, ['aanvraagtermijn', 3]);
      await zet(trx, ['aanvraagtermijn', null]);
      expect(await fout(trx, () => m0124.down(trx))).toContain('terug zou die weer laten gelden');
      await zet(trx, ['eigen drempelbedrag', null]);
    });
  });

  it('met een goedgekeurd voorstel komt precies dat beleid erin, elke waarde één keer', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      expect(await fout(trx, () => zet(trx, PERCENTAGE))).toContain('vraagt een tweede persoon');
      const voorstel = await stelVoor(trx);
      expect(await fout(trx, () => zet(trx, PERCENTAGE, { voorstel }))).toContain('niet goedgekeurd');
      await alsGijs(trx);
      await handelAf(trx, voorstel);
      for (const [rij, anders] of [
        [['draagkrachtpercentage', 4001], {}],
        [PERCENTAGE, { geldt_van: plusMaanden(VAN, 1) }],
        [PERCENTAGE, { geldt_tot_en_met: plusDagen(TOT, 1) }],
        [PERCENTAGE, { bron: 'Iets anders' }],
        [['aanvraagtermijn', 3], {}],
        [['eigen drempelbedrag', null], {}],
        [['drempelbedrag', 5000], {}],
      ] as const) {
        expect(await fout(trx, () => zet(trx, rij, { voorstel, ...anders })), String(rij)).toContain('iets anders');
      }
      for (const rij of WAARDEN) await zet(trx, rij, { voorstel });
      expect(await fout(trx, () => zet(trx, PERCENTAGE, { voorstel }))).toContain('een_keer');
      const [regel, ...rest] = await trx
        .selectFrom('beleid_wijziging')
        .select(['geldt_van', 'geldt_tot_en_met', 'bron', 'actor', 'actortype', 'voorstel'])
        .where('voorstel', '=', voorstel)
        .execute();
      expect(rest).toEqual([]);
      expect(regel).toEqual({
        geldt_van: VAN,
        geldt_tot_en_met: TOT,
        bron: BRON,
        actor: 'gijs-0124',
        actortype: 'medewerker',
        voorstel,
      });
    });
  });

  it('is het beleid intussen gewijzigd, dan gaat goedkeuren niet door; een landelijk bedrag telt daarvoor niet', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const voorstel = await stelVoor(trx);
      await alsBeheerrol(trx);
      await zet(trx, ['drempelbedrag', 19_000]);
      await alsGijs(trx);
      expect(await fout(trx, () => handelAf(trx, voorstel))).toBe('');
      await alsBeheerrol(trx);
      await zet(trx, ['draagkrachtperiode', 6]);
      await alsGijs(trx);
      expect(await fout(trx, () => handelAf(trx, voorstel))).toContain('niet meer klopt');
      await handelAf(trx, voorstel, 'afgewezen', 'Synthetisch');
    });
  });

  it('komt er na het goedkeuren ander beleid, dan is het voorstel niet meer te gebruiken', async () => {
    await inTransactie(async (trx) => {
      const voorstel = await goedgekeurd(trx);
      await alsBeheerrol(trx);
      await zet(trx, ['draagkrachtperiode', 6]);
      await alsGijs(trx);
      expect(await fout(trx, () => zet(trx, PERCENTAGE, { voorstel }))).toContain('iets anders');
    });
  });

  it('een voorstel over het beleid heeft alles, en een voorstel over een controle niets daarvan', async () => {
    await inTransactie(async (trx) => {
      await alsBram(trx);
      const poging = (anders: Partial<Voorstelrij>) => fout(trx, () => stelVoor(trx, anders));
      expect(await poging({ controle: 'toets' })).toContain('onderwerp_geldig');
      expect(await poging({ soort: 'uitzetten' })).toContain('geldig');
      expect(await poging({ soort: 'uitzetten', controle: 'toets' })).toContain('beleid_geldig');
      for (const anders of [
        { bron: undefined },
        { bron: ' ' },
        { draagkrachtperiode: undefined },
        { draagkrachtperiode: 0 },
        { draagkrachtpercentage: 10_001 },
        { eigen_drempelbedrag: -1 },
        { drempelbedrag_toepassen: false },
        { aanvraagtermijn: 61 },
        { geldt_van: plusDagen(VAN, 1) },
        { geldt_tot_en_met: plusDagen(TOT, 1) },
        { geldt_tot_en_met: plusDagen(VAN, -1) },
      ]) {
        expect(await poging(anders), JSON.stringify(anders)).toContain('beleid_geldig');
      }
      expect(await poging({ geldt_van: eersteDagVanDeMaand(plusDagen(VAN, -40) as Kalenderdatum) })).toContain(
        'terugwerkende_kracht',
      );
    });
  });

  it('vervallen kan alleen wat mag ontbreken', async () => {
    await inTransactie(async (trx) => {
      expect(await fout(trx, () => zet(trx, ['draagkrachtperiode', null]))).toContain('vervalt_geldig');
      expect(await fout(trx, () => zet(trx, ['aanvraagtermijn', null], { waarde: 3 }))).toContain('vervalt_geldig');
      expect(await fout(trx, () => zet(trx, ['aanvraagtermijn', 0]))).toContain('waarde_geldig');
      await zet(trx, ['aanvraagtermijn', null]);
    });
  });

  it('de audit noemt het voorstel en elke rij, met het doel van wie het deed', async () => {
    await inTransactie(async (trx) => {
      const voorstel = await goedgekeurd(trx);
      await zet(trx, PERCENTAGE, { voorstel });
      await alsBeheerrol(trx);
      const regels = await trx
        .selectFrom('audit')
        .select(['actor', 'handeling', 'objecttype', 'doel'])
        .where('actor', 'in', ['bram-0124', 'gijs-0124'])
        .orderBy('id')
        .execute();
      expect(regels.map((r) => [r.actor, r.handeling, r.objecttype, r.doel])).toEqual([
        ['bram-0124', 'voorstellen', 'voorstel', 'inrichting beheren'],
        ['gijs-0124', 'goedkeuren', 'voorstel', 'inrichting goedkeuren'],
        ['gijs-0124', 'toevoegen', 'parameter', 'inrichting goedkeuren'],
      ]);
    });
  });

  it('de beheerrol voegt beleid toe zonder voorstel', async () => {
    await inTransactie(async (trx) => {
      await zet(trx, PERCENTAGE);
      const [regel] = await trx.selectFrom('beleid_wijziging').selectAll().orderBy('id', 'desc').limit(1).execute();
      expect(regel).toMatchObject({ geldt_van: VAN, actortype: 'beheer', voorstel: null });
    });
  });
});
