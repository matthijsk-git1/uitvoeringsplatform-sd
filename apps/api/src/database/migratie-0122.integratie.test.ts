import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { controlesVandaag, leesControles } from '../controle/adapters/database/controle-lezen.js';
import { CONTROLES } from '../controle/domain/controle.js';
import { plusDagen } from '../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../klok.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { vergeetWijkteams } from '../testhulp/wijkteam-terug.testhulp.js';
import * as m0122 from './migraties/0122-controle.js';
import type { Schema } from './schema.js';

// Migratie 0122 (R-078; ADR-0052, aanvulling 2026-12-29, deel 3): de controles met een ingangsdag. Als beheerrol in een transactie die altijd teruggaat
// (LES-0011). Synthetisch.
const ROLLEN = ['app', 'inkomen', 'teambeheer', 'ketenverzender', 'vernietiger', 'kennisgever', 'betaler'];
const VANDAAG = vandaagInNederland();
const over = (dagen: number) => plusDagen(VANDAAG, dagen);
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Zonder wat er al stond, en wat andere tests vastlegden: een vastlegging gaat anders nooit weg. */
const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await sql`alter table controle disable trigger user`.execute(trx);
      await sql`delete from controle`.execute(trx);
      await sql`alter table controle enable trigger user`.execute(trx);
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

const voegToe = (trx: Transaction<Schema>, controle: string, aan: boolean | null, geldt_van: string = VANDAAG) =>
  trx.insertInto('controle').values({ controle, aan, geldt_van }).execute();
const vandaag = async (trx: Transaction<Schema>) => {
  const staatAan = await controlesVandaag(trx);
  return CONTROLES.map(staatAan);
};
const kolommen = async (trx: Transaction<Schema>) =>
  (
    await sql`select toets, voorbereider_mag_vaststellen as voorbereider, melden_namens_ander as namens
      from gemeente_instelling`.execute(trx)
  ).rows;

const alsBeheer = async (trx: Transaction<Schema>) => {
  await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0122', true),
    set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};

describe('migratie 0122: de controles', () => {
  it('de testgemeenten houden wat ze hadden: Vlietdorp toetst en laat melden voor een ander toe, Heuvelstad geen van beide', async () => {
    const eersteRijen = async (gemeente: string) => {
      const eigen = beheerdatabase(gemeente);
      try {
        const rijen = await sql<{ controle: string; aan: boolean }>`
          select distinct on (controle) controle, aan from controle order by controle, id`.execute(eigen);
        return Object.fromEntries(rijen.rows.map((r) => [r.controle, r.aan]));
      } finally {
        await eigen.destroy();
      }
    };
    expect(await eersteRijen('vlietdorp')).toEqual({
      toets: true,
      'andere-vaststeller': true,
      'alleen-voor-jezelf': false,
    });
    expect(await eersteRijen('heuvelstad')).toEqual({
      toets: false,
      'andere-vaststeller': true,
      'alleen-voor-jezelf': true,
    });
  });

  it('terug zet de stand van vandaag in de kolommen, en op neemt die weer over als beginstand; beide mogen twee keer', async () => {
    await inTransactie(async (trx) => {
      await vergeetWijkteams(trx);
      await voegToe(trx, 'toets', true);
      await voegToe(trx, 'toets', false);
      await voegToe(trx, 'andere-vaststeller', false);
      await m0122.down(trx);
      await m0122.down(trx);
      // Over `alleen-voor-jezelf` lag niets vast: dan staat ze aan.
      expect(await kolommen(trx)).toEqual([{ toets: 'nooit', voorbereider: true, namens: false }]);
      await m0122.up(trx);
      await m0122.up(trx);
      expect(await vandaag(trx)).toEqual([false, false, true]);
      const rijen = await trx
        .selectFrom('controle_wijziging')
        .select(['controle', 'geldt_van', 'aan', 'tijdstip', 'actor'])
        .orderBy('id')
        .execute();
      expect(rijen).toEqual(
        [
          ['toets', false],
          ['andere-vaststeller', false],
          ['alleen-voor-jezelf', true],
        ].map(([controle, aan]) => ({ controle, aan, geldt_van: VANDAAG, tijdstip: null, actor: null })),
      );
    });
  });

  it('na terug en op telt het nummer door: de geschiedenis noemt nooit twee rijen hetzelfde', async () => {
    await inTransactie(async (trx) => {
      await vergeetWijkteams(trx);
      await voegToe(trx, 'toets', true);
      const nummer = async () => Math.max(...(await leesControles(trx)).map((r) => r.volgnummer));
      const eerste = await nummer();
      await m0122.down(trx);
      await m0122.up(trx);
      expect(await nummer()).toBeGreaterThan(eerste);
    });
  });

  it('terug weigert zolang er iets gepland staat', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, 'toets', false, over(3));
      expect(await fout(trx, () => m0122.down(trx))).toContain('terug zou die weggooien');
      await voegToe(trx, 'toets', null, over(3));
      expect(await fout(trx, () => m0122.down(trx))).toBe('');
    });
  });

  it('een bekende controle, geen dag in het verleden, en intrekken alleen vooraf', async () => {
    await inTransactie(async (trx) => {
      const poging = (aan: boolean | null, dag: string, controle = 'toets') =>
        fout(trx, () => voegToe(trx, controle, aan, dag));
      expect(await poging(true, VANDAAG, 'vier ogen')).toContain('controle_geldig');
      expect(await poging(true, over(-1))).toContain('niet_met_terugwerkende_kracht');
      expect(await poging(null, VANDAAG)).toContain('intrekken_vooraf');
      for (const controle of CONTROLES) expect(await poging(false, VANDAAG, controle)).toBe('');
    });
  });

  it('een vastlegging verandert nooit en gaat nooit weg, ook niet door de beheerrol', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, 'toets', true);
      for (const opdracht of [sql`update controle set aan = false`, sql`delete from controle`]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('een controle verandert nooit');
      }
      expect(await fout(trx, () => sql`truncate controle`.execute(trx))).not.toBe('');
    });
  });

  it('het beheer zet een controle alleen aan: uitzetten en intrekken weigert de database (ADR-0052)', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, 'toets', false);
      await voegToe(trx, 'toets', true, over(5));
      await alsBeheer(trx);
      for (const controle of CONTROLES) {
        expect(await fout(trx, () => voegToe(trx, controle, false))).toContain('vraagt een tweede persoon');
      }
      expect(await fout(trx, () => voegToe(trx, 'toets', null, over(5)))).toContain('vraagt een tweede persoon');
      await voegToe(trx, 'toets', true, over(2));
      expect(
        await trx
          .selectFrom('controle_wijziging')
          .select(['controle', 'geldt_van', 'aan', 'actor', 'actortype'])
          .orderBy('id', 'desc')
          .limit(1)
          .execute(),
      ).toEqual([
        { controle: 'toets', geldt_van: over(2), aan: true, actor: 'beheerder-0122', actortype: 'medewerker' },
      ]);
      await sql`reset role`.execute(trx);
      expect(
        await trx
          .selectFrom('audit')
          .select(['handeling', 'objecttype', 'doel'])
          .where('actor', '=', 'beheerder-0122')
          .execute(),
      ).toEqual([{ handeling: 'toevoegen', objecttype: 'controle', doel: 'inrichting beheren' }]);
    });
  });

  it('per controle de laatste wijziging, want ze horen bij twee onderdelen van het scherm', async () => {
    await inTransactie(async (trx) => {
      const nu = (await sql<{ nu: Date }>`select now() as nu`.execute(trx)).rows[0]?.nu;
      const laatst = async () => {
        const rijen = await trx
          .selectFrom('inrichting_laatst_gewijzigd')
          .select(['veld', 'tijdstip'])
          .where('tabel', '=', 'controle')
          .execute();
        return new Map(rijen.map((r) => [r.veld, r.tijdstip.getTime()]));
      };
      const voor = await laatst();
      await voegToe(trx, 'alleen-voor-jezelf', true);
      expect(await laatst()).toEqual(new Map([...voor, ['alleen-voor-jezelf', nu?.getTime()]]));
    });
  });

  it('de toepassing leest de controles; de geschiedenis en de aantallen zijn alleen voor het beheer', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['controle', 'controle_wijziging']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'app controle SELECT',
      'teambeheer controle SELECT',
      'teambeheer controle_wijziging SELECT',
    ]);
    const kolommenrechten = await sql<{ recht: string }>`
      select r || ' ' || k collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['id', 'controle', 'geldt_van', 'aan', 'vastgelegd_op']) k
      where has_column_privilege(r || '_vlietdorp', 'controle', k, 'INSERT') order by 1`.execute(db);
    expect(kolommenrechten.rows.map((r) => r.recht)).toEqual([
      'teambeheer aan',
      'teambeheer controle',
      'teambeheer geldt_van',
    ]);
    const mag = await sql<{ rol: string }>`
      select r as rol from unnest(${sql.val(ROLLEN)}::text[]) r
      where has_function_privilege(r || '_vlietdorp', 'aangeboden_per_toets()', 'EXECUTE')`.execute(db);
    expect(mag.rows).toEqual([{ rol: 'teambeheer' }]);
  });
});

describe('migratie 0122: hoeveel aangeboden besluiten er wachten', () => {
  const run = randomUUID().slice(0, 8);

  it('telt per toets de laatste aanbieding, tot het besluit, de terugsturing of de intrekking', async () => {
    await inTransactie(async (trx) => {
      const zonderToets = async () => {
        const { rows } = await sql<{ toets: string; aantal: number }>`select * from aangeboden_per_toets()`.execute(
          trx,
        );
        return rows.find((r) => r.toets === 'nooit')?.aantal ?? 0;
      };
      const voor = await zonderToets();
      const { id: voorziening } = await trx.selectFrom('voorziening').select('id').executeTakeFirstOrThrow();
      const DAG = '2027-02-01';
      const tijdstip = `${DAG}T10:00:00Z`;
      const biedAan = async (naam: string, toets: string | null = 'nooit') => {
        const aanvraag = `A-${naam}-${run}`;
        const melding = `M-${naam}-${run}`;
        await trx.insertInto('melding').values({ id: melding, meldingsdatum: DAG, team: 'standaard' }).execute();
        await trx
          .insertInto('aanvraag')
          .values({
            id: aanvraag,
            melding,
            voorziening,
            aanvraagdatum: DAG,
            weg: 'balie',
            geregistreerd_op: tijdstip,
            geregistreerd_door: 'u-proef',
          })
          .execute();
        await trx
          .insertInto('conceptbeschikking')
          .values(
            [1, 2].map((volgnummer) => ({ aanvraag, volgnummer, opgeslagen_door: 'u-proef', opgeslagen_op: tijdstip })),
          )
          .execute();
        await trx
          .insertInto('aanbieding')
          .values({ aanvraag, volgnummer: 2, aangeboden_door: 'u-proef', aangeboden_op: tijdstip, toets })
          .execute();
        return aanvraag;
      };
      const erbij = async () => (await zonderToets()) - voor;
      const eerste = await biedAan('een');
      await biedAan('met', 'altijd');
      await biedAan('oud', null);
      const tweede = await biedAan('twee');
      expect(await erbij()).toBe(2);
      await trx
        .insertInto('toets')
        .values({
          aanvraag: eerste,
          volgnummer: 2,
          uitkomst: 'teruggestuurd',
          reden: 'Synthetisch',
          getoetst_door: 'u-toetser',
          getoetst_op: tijdstip,
        })
        .execute();
      expect(await erbij()).toBe(1);
      await trx
        .insertInto('conceptbeschikking')
        .values({ aanvraag: tweede, volgnummer: 3, opgeslagen_door: 'u-proef', opgeslagen_op: tijdstip })
        .execute();
      expect(await erbij()).toBe(0);
    });
  });
});
