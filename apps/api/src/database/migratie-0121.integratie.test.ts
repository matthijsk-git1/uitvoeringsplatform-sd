import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesAanvullingen } from '../inkomen/adapters/database/aanvulling-opslag.js';
import { standVanDeAanvulling, stilstandVan } from '../inkomen/domain/aanvulling.js';
import { kalenderdatum, plusDagen } from '../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../klok.js';
import { KADERS, TERMIJNEN } from '../signaalgrens/domain/signaalgrens.js';
import { zetBijstandsaanvraagKlaar, zetPartner } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase, zetJeugdaanvraagKlaar, zetJeugdbesluitKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0121 from './migraties/0121-signaalgrens.js';
import type { Schema } from './schema.js';

// Migratie 0121 (R-077; ADR-0052, aanvulling 2026-12-29, deel 2): de signaalgrenzen met een ingangsdag. Als beheerrol in een transactie die altijd
// teruggaat (LES-0011). Synthetisch.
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

/** Zonder wat andere tests vastlegden: een signaalgrens gaat anders nooit weg. */
const inTransactie = async (werk: (trx: Transaction<Schema>) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      await sql`alter table signaalgrens disable trigger user`.execute(trx);
      await sql`delete from signaalgrens`.execute(trx);
      await sql`alter table signaalgrens enable trigger user`.execute(trx);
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

const voegToe = (trx: Transaction<Schema>, termijn: string, dagen: number | null, geldt_van: string = VANDAAG) =>
  trx.insertInto('signaalgrens').values({ termijn, dagen, geldt_van }).execute();

const alsBeheer = async (trx: Transaction<Schema>) => {
  await sql`select set_config('uitvoeringsplatform.actor', 'beheerder-0121', true),
    set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
  await sql`set local role teambeheer_vlietdorp`.execute(trx);
};

describe('migratie 0121: de signaalgrenzen', () => {
  it('up en down mogen twee keer, en daarna telt het nummer door', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, 'wmo-onderzoek', 14);
      const nummer = async () =>
        (
          await sql<{ object: string }>`select object from inrichting_geschiedenis
          where tabel = 'signaalgrens' order by id desc limit 1`.execute(trx)
        ).rows[0]?.object ?? '';
      const eerste = await nummer();
      // Migratie 0121 kent de tabellen van migratie 0122 en 0126 niet, ook niet in de geschiedenis. Die groeit alleen; deze test gaat altijd terug.
      await sql`set local session_replication_role = replica`.execute(trx);
      await sql`delete from inrichting_geschiedenis where tabel in ('controle', 'wijkteam')`.execute(trx);
      await sql`set local session_replication_role = origin`.execute(trx);
      expect(eerste).toMatch(/^wmo-onderzoek\/\d+$/);
      await m0121.down(trx);
      await m0121.down(trx);
      await m0121.up(trx);
      await m0121.up(trx);
      await voegToe(trx, 'wmo-onderzoek', 21);
      const tweede = await nummer();
      expect(Number(tweede.split('/')[1])).toBeGreaterThan(Number(eerste.split('/')[1]));
    });
  });

  it('terug weigert als er iets anders geldt dan het vaste aantal, of als er iets gepland staat', async () => {
    await inTransactie(async (trx) => {
      const weigert = async () => (await fout(trx, () => m0121.down(trx))).includes('terug zou die weggooien');
      await voegToe(trx, 'wmo-beslissen', 5);
      expect(await weigert()).toBe(false);
      await voegToe(trx, 'jeugd-beslissen', 14, over(3));
      expect(await weigert()).toBe(true);
      await voegToe(trx, 'jeugd-beslissen', null, over(3));
      expect(await weigert()).toBe(false);
      await voegToe(trx, 'wmo-beslissen', 7);
      expect(await weigert()).toBe(true);
    });
  });

  it('de database kent dezelfde termijnen, laagste en hoogste als het domein', async () => {
    await inTransactie(async (trx) => {
      for (const termijn of TERMIJNEN) {
        const { laagste, hoogste } = KADERS[termijn];
        const mag = async (dagen: number) => (await fout(trx, () => voegToe(trx, termijn, dagen))) === '';
        const uitkomsten = [];
        for (const dagen of [laagste - 1, laagste, hoogste, hoogste + 1]) uitkomsten.push(await mag(dagen));
        expect([termijn, ...uitkomsten]).toEqual([termijn, false, true, true, false]);
      }
      expect(await fout(trx, () => voegToe(trx, 'jeugd-onderzoek', 14))).toContain('termijn_geldig');
    });
  });

  it('de ingangsdag ligt nooit in het verleden, en intrekken kan alleen vooraf', async () => {
    await inTransactie(async (trx) => {
      const poging = (dagen: number | null, dag: string) => fout(trx, () => voegToe(trx, 'wmo-onderzoek', dagen, dag));
      expect(await poging(21, over(-1))).toContain('niet_met_terugwerkende_kracht');
      expect(await poging(null, VANDAAG)).toContain('intrekken_vooraf');
      expect([await poging(21, VANDAAG), await poging(null, over(1))]).toEqual(['', '']);
    });
  });

  it('een vastlegging verandert nooit en gaat nooit weg, ook niet door de beheerrol', async () => {
    await inTransactie(async (trx) => {
      await voegToe(trx, 'wmo-onderzoek', 21);
      for (const opdracht of [sql`update signaalgrens set dagen = 20`, sql`delete from signaalgrens`]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('een signaalgrens verandert nooit');
      }
      expect(await fout(trx, () => sql`truncate signaalgrens`.execute(trx))).not.toBe('');
    });
  });

  it('het beheer voegt toe; de geschiedenis en de audit noemen de beheerder, en de rest blijft dicht', async () => {
    await inTransactie(async (trx) => {
      await alsBeheer(trx);
      for (const opdracht of [
        sql`update signaalgrens set dagen = 20`,
        sql`delete from signaalgrens`,
        sql`insert into signaalgrens (termijn, dagen, vastgelegd_op) values ('wmo-onderzoek', 20, '2020-01-01')`,
        sql`select 1 from inrichting_geschiedenis`,
        sql`select meldingsdatum from melding`,
        sql`select datum_van_ontvangst from jeugdaanvraag`,
        sql`select datum_van_ontvangst from inkomensaanvraag`,
      ]) {
        expect(await fout(trx, () => opdracht.execute(trx))).toContain('permission denied');
      }
      await voegToe(trx, 'wmo-onderzoek', 21, over(2));
      expect(
        await trx
          .selectFrom('signaalgrens_wijziging')
          .select(['termijn', 'geldt_van', 'dagen', 'actor', 'actortype'])
          .orderBy('id', 'desc')
          .limit(1)
          .execute(),
      ).toEqual([
        {
          termijn: 'wmo-onderzoek',
          geldt_van: over(2),
          dagen: 21,
          actor: 'beheerder-0121',
          actortype: 'medewerker',
        },
      ]);
      await sql`reset role`.execute(trx);
      expect(
        await trx
          .selectFrom('audit')
          .select(['handeling', 'objecttype', 'doel'])
          .where('actor', '=', 'beheerder-0121')
          .execute(),
      ).toEqual([{ handeling: 'toevoegen', objecttype: 'signaalgrens', doel: 'inrichting beheren' }]);
    });
  });

  it('de domeinen lezen de grens; de geschiedenis en de aantallen zijn alleen voor het beheer', async () => {
    const { rows } = await sql<{ recht: string }>`
      select r || ' ' || t || ' ' || p collate "C" as recht from unnest(${sql.val(ROLLEN)}::text[]) r,
        unnest(array['signaalgrens', 'signaalgrens_wijziging']) t,
        unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
      where has_table_privilege(r || '_vlietdorp', t, p) order by 1`.execute(db);
    expect(rows.map((r) => r.recht)).toEqual([
      'app signaalgrens SELECT',
      'inkomen signaalgrens SELECT',
      'teambeheer signaalgrens SELECT',
      'teambeheer signaalgrens_wijziging SELECT',
    ]);
    const mag = await sql<{ rol: string }>`
      select r as rol from unnest(${sql.val(ROLLEN)}::text[]) r
      where has_function_privilege(r || '_vlietdorp', 'lopende_termijnen(text)', 'EXECUTE')`.execute(db);
    expect(mag.rows).toEqual([{ rol: 'teambeheer' }]);
  });
});

describe('migratie 0121: van hoeveel zaken een termijn loopt', () => {
  const run = randomUUID().slice(0, 8);
  /** Een dag waarop geen andere test iets laat beginnen. */
  const DAG = '2024-02-29';
  const lopend = async (trx: Transaction<Schema>, termijn: string) =>
    (
      await sql<{ begindag: string; aangevuld_op: string | null; aantal: number }>`
        select * from lopende_termijnen(${termijn})`.execute(trx)
    ).rows;
  const aantal = async (trx: Transaction<Schema>, termijn: string, begindag: string) =>
    (await lopend(trx, termijn)).filter((r) => r.begindag === begindag).reduce((som, r) => som + r.aantal, 0);

  it('Wmo: het onderzoek loopt tot het verslag of de aanvraag, het beslissen tot de melding is afgerond', async () => {
    await inTransactie(async (trx) => {
      const m = (naam: string) => `M-${naam}-${run}`;
      await trx
        .insertInto('melding')
        .values(
          ['een', 'twee', 'verslag', 'concept', 'aanvraag', 'klaar'].map((naam) => ({
            id: m(naam),
            meldingsdatum: DAG,
            team: 'standaard',
            status: naam === 'klaar' ? 'afgerond' : 'nieuw',
          })),
        )
        .execute();
      await trx
        .insertInto('verslag')
        .values(['verslag', 'concept'].map((naam) => ({ id: `V-${naam}-${run}`, melding: m(naam) })))
        .execute();

      await sql`insert into herkomst (id, soort) values (${`h-${run}`}, 'brp')`.execute(trx);
      await sql`insert into persoon (id, voornamen, achternaam, geboortedatum, gegevens_herkomst)
        values (${`p-${run}`}, 'Nora', 'Synthetisch', '1992-06-15', ${`h-${run}`})`.execute(trx);

      await trx
        .insertInto('verslagversie')
        .values({
          verslag: `V-verslag-${run}`,
          versie: 1,
          verstrekt_op: `${DAG}T10:00:00Z`,
          verstrekt_aan: `p-${run}`,
          verstrekt_door: 'u-proef',
        })
        .execute();
      const { id: voorziening } = await trx.selectFrom('voorziening').select('id').executeTakeFirstOrThrow();
      const aanvraag = (naam: string) => ({
        id: `A-${naam}-${run}`,
        melding: m(naam),
        voorziening,
        aanvraagdatum: DAG,
        weg: 'balie',
        geregistreerd_op: `${DAG}T10:00:00Z`,
        geregistreerd_door: 'u-proef',
      });
      await trx
        .insertInto('aanvraag')
        .values([aanvraag('aanvraag'), aanvraag('klaar')])
        .execute();
      expect([await aantal(trx, 'wmo-onderzoek', DAG), await aantal(trx, 'wmo-beslissen', DAG)]).toEqual([3, 1]);
    });
  });

  it('Jeugd: tot het besluit bekend is, per post dus tot de verzending, of tot het dossier dicht is', async () => {
    await inTransactie(async (trx) => {
      const dag = '2027-02-08';
      const voor = await aantal(trx, 'jeugd-beslissen', dag);
      const erbij = async () => (await aantal(trx, 'jeugd-beslissen', dag)) - voor;
      await zetJeugdaanvraagKlaar(trx, `open-${run}`);
      await zetJeugdbesluitKlaar(trx, `bekend-${run}`);
      expect(await erbij()).toBe(1);
      await zetJeugdbesluitKlaar(trx, `post-${run}`);
      await sql`alter table jeugdbesluit disable trigger user`.execute(trx);
      const post = `JA-post-${run}`;
      await sql`update jeugdbesluit set kanaal = 'post', bekendgemaakt_op = null where aanvraag = ${post}`.execute(trx);
      expect(await erbij()).toBe(2);
      await trx
        .insertInto('jeugdbesluit_verzending')
        .values({ aanvraag: post, verzonden_op: '2027-03-16', actor: 'u-proef', tijdstip: '2027-03-16T10:00:00Z' })
        .execute();
      expect(await erbij()).toBe(1);
      await trx
        .insertInto('jeugdsluiting')
        .values({ aanvraag: `JA-open-${run}`, actor: 'u-proef', tijdstip: '2027-03-16T10:00:00Z', retouren_gezien: 0 })
        .execute();
      expect(await erbij()).toBe(0);
    });
  });

  it('Inkomen: het wachten op stukken telt zoals in het domein', async () => {
    await inTransactie(async (trx) => {
      const BESLUIT = 'besluit van de Raad';
      const TOESTEMMING = 'toestemming partner';
      const { team, persoon } = await zetBijstandsaanvraagKlaar(trx, `basis-${run}`);
      const op = (dagen: number, uur = '09') => `${over(dagen)}T${uur}:00:00Z`;
      /** Elke aanvraag op een eigen dag, zodat haar regel terug te vinden is. */
      let dagen = -400;
      const aanvraagMet = async (
        uiterlijk: number,
        soorten: string[],
        ontvangen: [string, number][],
        antwoordVanDePartner?: number,
      ) => {
        dagen -= 1;
        const dag = over(dagen);
        const { aanvraag } = await zetBijstandsaanvraagKlaar(trx, `${-dagen}-${run}`, { team, persoon, dag });
        const vraag = { aanvraag, gevraagd_op: over(-20), uiterlijk: over(uiterlijk), actor: 'u-ivo' };
        await trx
          .insertInto('inkomensaanvulling')
          .values({ ...vraag, stukken: soorten, tijdstip: op(-20) })
          .execute();
        for (const [soort, wanneer] of ontvangen) {
          await trx
            .insertInto('inkomensontvangst')
            .values({ aanvraag, soort, ontvangen_op: over(wanneer), actor: 'u-ivo', tijdstip: op(wanneer, '10') })
            .execute();
        }
        if (antwoordVanDePartner !== undefined) {
          const bekend_op = over(antwoordVanDePartner);
          await zetPartner(trx, aanvraag);
          await sql`insert into inkomensfeit (aanvraag, volgnummer, soort, toestemming, geldt_vanaf, bekend_op, herkomst, vastgelegd_door, vastgelegd_op)
            values (${aanvraag}, 9, ${TOESTEMMING}, 'ja', ${bekend_op}, ${bekend_op}, 'partner', 'p-proef', ${op(antwoordVanDePartner, '10')})`.execute(
            trx,
          );
        }
        const rij = (await lopend(trx, 'inkomen-beslissen')).find((r) => r.begindag === dag);
        const gelezen = (await leesAanvullingen(trx, [aanvraag])).get(aanvraag);
        if (rij === undefined || gelezen === undefined) throw new Error('De aanvraag loopt niet');
        const { einde, dagen: gewacht } = standVanDeAanvulling(gelezen, VANDAAG);
        const uitDeDatabase = stilstandVan(
          gelezen.verzoek,
          rij.aangevuld_op === null ? null : kalenderdatum(rij.aangevuld_op),
          VANDAAG,
        );
        expect(uitDeDatabase).toEqual({ einde, dagen: gewacht });
        return [rij.aangevuld_op, einde];
      };

      expect(await aanvraagMet(5, [BESLUIT], [])).toEqual([null, null]);
      expect(await aanvraagMet(5, [BESLUIT], [[BESLUIT, -10]])).toEqual([over(-10), over(-10)]);
      const twee = [BESLUIT, 'bewijs van inkomen'];
      expect(await aanvraagMet(5, twee, [[BESLUIT, -10]])).toEqual([null, null]);
      const beide: [string, number][] = [
        [BESLUIT, -10],
        ['bewijs van inkomen', -4],
      ];
      expect(await aanvraagMet(5, twee, beide)).toEqual([over(-4), over(-4)]);
      // Te laat, of helemaal niet: dan stopt het wachten na de laatste dag om aan te vullen.
      expect(await aanvraagMet(-8, twee, beide)).toEqual([over(-4), over(-8)]);
      expect(await aanvraagMet(-8, [BESLUIT], [])).toEqual([null, over(-8)]);
      // Het antwoord van de partner in het portaal is ook een gevraagd stuk dat binnen is (R-098 van inkomen).
      expect(await aanvraagMet(5, [TOESTEMMING], [])).toEqual([null, null]);
      expect(await aanvraagMet(5, [TOESTEMMING], [], -6)).toEqual([over(-6), over(-6)]);
      expect(await aanvraagMet(5, [BESLUIT, TOESTEMMING], [[BESLUIT, -10]], -6)).toEqual([over(-6), over(-6)]);
    });
  });
});
