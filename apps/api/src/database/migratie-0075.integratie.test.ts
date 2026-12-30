import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HERVERDEELREDENEN, TEAMOVERDRACHTREDENEN } from '../herverdeling/domain/reden.js';
import { beheerdatabase, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import * as m0075 from './migraties/0075-ander-team.js';
import * as m0081 from './migraties/0081-eerste-toewijzing-zonder-reden.js';
import type { Schema } from './schema.js';

// Migratie 0075 (R-010 en R-023 van de Wmo, R-041 van Jeugd; ADR-0027 en ADR-0035, aanvulling 2026-12-25; AUD-017): het team dat nieuwe
// meldingen krijgt, en een zaak naar een ander team van hetzelfde domein. Als beheerrol in een transactie die altijd teruggaat (LES-0011).
const run = randomUUID().slice(0, 8);
const NOORD = `noord-${run}`;
const OOST = `oost-${run}`;
const JEUGD = `jeugd-${run}`;
const JEUGD_OOST = `jeugd-oost-${run}`;
const MELDING = `M-${run}`;
const AANVRAAG = `JA-${run}`;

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
      await zetJeugdaanvraagKlaar(trx, run);
      await trx
        .insertInto('team')
        .values([
          { id: NOORD, naam: 'Proef Noord' },
          { id: OOST, naam: 'Proef Oost' },
          { id: JEUGD_OOST, naam: 'Proef Jeugd Oost', domein: 'jeugd' },
        ])
        .execute();
      await trx.insertInto('melding').values({ id: MELDING, meldingsdatum: '2027-02-08', team: NOORD }).execute();
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

/** Als een andere rol, en daarna weer als beheerrol. */
async function foutAls(trx: Transaction<Schema>, rol: string, opdracht: () => Promise<unknown>): Promise<string> {
  // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste rolnaam uit deze test, geen invoer
  await sql`set local role ${sql.ref(rol)}`.execute(trx);
  const fout = await foutVan(trx, opdracht);
  await sql`reset role`.execute(trx);
  return fout;
}

const wmoOverdracht = { soort: 'ander team', van_team: NOORD, naar_team: OOST, reden: 'hoort bij een ander team' };
const wmo = (trx: Transaction<Schema>, anders: Record<string, string | null>) => () =>
  trx
    .insertInto('toewijzing')
    .values({
      melding: MELDING,
      soort: 'ander team',
      consulent: null,
      actor: 'tara-0075',
      tijdstip: '2027-02-09T09:00:00Z',
      ...anders,
    })
    .execute();
const jeugd = (trx: Transaction<Schema>, nummer: number, anders: Record<string, string | null>) => () =>
  trx
    .insertInto('jeugdtoewijzing')
    .values({
      aanvraag: AANVRAAG,
      nummer,
      consulent: null,
      reden: null,
      toelichting: null,
      actor: 'joost-0075',
      tijdstip: '2027-02-09T09:00:00Z',
      ...anders,
    })
    .execute();

describe('migratie 0075: het team voor nieuwe meldingen', () => {
  it('elke gemeente begint bij het standaardteam; leeg of een Jeugdteam kan niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const standaard = await sql<{ waarde: string }>`select column_default as waarde from information_schema.columns
        where table_name = 'gemeente_instelling' and column_name = 'wmo_team'`.execute(trx);
      expect(standaard.rows).toEqual([{ waarde: "'standaard'::text" }]);

      const stelIn = (team: string | null) => () =>
        sql`update gemeente_instelling set wmo_team = ${team}`.execute(trx) as Promise<unknown>;
      expect(await foutVan(trx, stelIn(OOST))).toBe('');
      expect(await foutVan(trx, stelIn(null))).toContain('not-null constraint');
      expect(await foutVan(trx, stelIn(JEUGD_OOST))).toContain('wijst alleen naar een team van de Wmo');
      expect(await foutVan(trx, stelIn(`onbekend-${run}`))).toContain('foreign key constraint');
    });
  });

  it('een melding ligt bij een team van de Wmo, ook als ze van team wisselt', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const naar = (team: string) => () => trx.updateTable('melding').set({ team }).where('id', '=', MELDING).execute();
      expect(await foutVan(trx, naar(OOST))).toBe('');
      expect(await foutVan(trx, naar(JEUGD_OOST))).toContain('melding.team wijst alleen naar een team van de Wmo');
      expect(
        await foutVan(trx, () =>
          trx
            .insertInto('melding')
            .values({ id: `${MELDING}-2`, meldingsdatum: '2027-02-08', team: JEUGD })
            .execute(),
        ),
      ).toContain('melding.team wijst alleen naar een team van de Wmo');
    });
  });
});

describe('migratie 0075: de geschiedenis van een overdracht', () => {
  it('Wmo: een rij zonder consulent, met twee verschillende teams en een reden uit de lijst', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const toelichting = 'Synthetische toelichting';
      for (const reden of TEAMOVERDRACHTREDENEN) {
        expect(await foutVan(trx, wmo(trx, { ...wmoOverdracht, reden, toelichting })), reden).toBe('');
      }
      const compleet = 'toewijzing_ander_team_compleet';
      for (const fout of [
        { consulent: 'fatima-0075' },
        { reden: null },
        { reden: 'afwezig' },
        { reden: 'anders' },
        { van_team: null },
        { naar_team: null },
        { naar_team: NOORD },
      ]) {
        expect(await foutVan(trx, wmo(trx, { ...wmoOverdracht, ...fout })), JSON.stringify(fout)).toContain(compleet);
      }
      // Herverdelen kent geen teams, en blijft zoals het was.
      const herverdeeld = { soort: 'herverdelen', consulent: 'daan-0075', reden: 'afwezig' };
      expect(await foutVan(trx, wmo(trx, herverdeeld))).toBe('');
      expect(await foutVan(trx, wmo(trx, { ...herverdeeld, naar_team: OOST }))).toContain(compleet);
      expect(await foutVan(trx, wmo(trx, { ...herverdeeld, consulent: null }))).toContain('toewijzing_hand_compleet');
    });
  });

  it('Jeugd: na een overdracht mag de eerste toewijzing zonder reden, en elke volgende niet', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const overdracht = { van_team: JEUGD, naar_team: JEUGD_OOST, reden: 'te hoge belasting' };
      const teams = 'jeugdtoewijzing_team_geldig';
      const reden = 'jeugdtoewijzing_reden_geldig';
      // Ook een aanvraag die nog niemand heeft, kan naar een ander team.
      expect(await foutVan(trx, jeugd(trx, 1, overdracht))).toBe('');
      await jeugd(trx, 1, { consulent: 'jasmijn-0075' })();
      expect(await foutVan(trx, jeugd(trx, 2, { ...overdracht, reden: null }))).toContain(reden);
      expect(await foutVan(trx, jeugd(trx, 2, { ...overdracht, reden: 'afwezig' }))).toContain(reden);
      expect(await foutVan(trx, jeugd(trx, 2, { ...overdracht, consulent: 'jelle-0075' }))).toContain(teams);
      expect(await foutVan(trx, jeugd(trx, 2, { ...overdracht, naar_team: JEUGD }))).toContain(teams);
      expect(await foutVan(trx, jeugd(trx, 2, { reden: 'afwezig' }))).toContain(teams);
      await jeugd(trx, 2, overdracht)();

      for (const uit of [null, ...HERVERDEELREDENEN]) {
        const rij = { consulent: 'jelle-0075', reden: uit, toelichting: uit && 'Synthetische toelichting' };
        expect(await foutVan(trx, jeugd(trx, 3, rij)), String(uit)).toBe('');
      }
      await jeugd(trx, 3, { consulent: 'jelle-0075' })();
      expect(await foutVan(trx, jeugd(trx, 4, { consulent: 'jasmijn-0075' }))).toContain(reden);
      expect(await foutVan(trx, jeugd(trx, 4, { consulent: 'jasmijn-0075', reden: 'afwezig' }))).toBe('');
    });
  });
});

describe('migratie 0075: de rechten', () => {
  it('de app-rol wijzigt het team van een zaak, en niet de keuze van de gemeente', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const app = 'app_vlietdorp';
      const melding = () => trx.updateTable('melding').set({ team: OOST }).where('id', '=', MELDING).execute();
      const aanvraag = () =>
        trx.updateTable('jeugdaanvraag').set({ team: JEUGD_OOST }).where('id', '=', AANVRAAG).execute();
      const datum = () =>
        trx.updateTable('melding').set({ meldingsdatum: '2020-01-01' }).where('id', '=', MELDING).execute();
      expect(await foutAls(trx, app, melding)).toBe('');
      expect(await foutAls(trx, app, aanvraag)).toBe('');
      expect(await foutAls(trx, app, datum)).toContain('permission denied');
      expect(
        await foutAls(trx, app, () => sql`update gemeente_instelling set wmo_team = ${OOST}`.execute(trx)),
      ).toContain('permission denied');
    });
  });

  it('het beheer wijzigt precies de twee teams, met een regel in de geschiedenis en de audit op naam van de beheerder', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const rol = 'teambeheer_vlietdorp';
      await sql`select set_config('uitvoeringsplatform.actor', ${`bram-${run}`}, true),
        set_config('uitvoeringsplatform.doel', 'inrichting beheren', true)`.execute(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- een vaste rolnaam uit deze test, geen invoer
      await sql`set local role ${sql.ref(rol)}`.execute(trx);
      await sql`update gemeente_instelling set wmo_team = ${OOST}`.execute(trx);
      await sql`update gemeente_instelling set jeugdteam = ${JEUGD_OOST}`.execute(trx);
      await sql`reset role`.execute(trx);

      expect(
        await trx
          .selectFrom('inrichting_geschiedenis')
          .select(['tabel', 'soort', 'actor', 'actortype', sql<string>`nieuw->>'wmo_team'`.as('wmo')])
          .where('actor', '=', `bram-${run}`)
          .orderBy('id')
          .execute(),
      ).toEqual(
        [OOST, OOST].map((wmo) => ({
          tabel: 'gemeente_instelling',
          soort: 'wijzigen',
          actor: `bram-${run}`,
          actortype: 'medewerker',
          wmo,
        })),
      );
      expect(
        await trx
          .selectFrom('audit')
          .select(['handeling', 'objecttype', 'doel'])
          .where('actor', '=', `bram-${run}`)
          .execute(),
      ).toEqual(
        Array(2).fill({ handeling: 'wijzigen', objecttype: 'gemeente_instelling', doel: 'inrichting beheren' }),
      );

      const weigert = async (opdracht: () => Promise<unknown>) =>
        expect(await foutAls(trx, rol, opdracht)).toContain('permission denied');
      await weigert(() => sql`update gemeente_instelling set gemeentecode = '0075'`.execute(trx));
      await weigert(() => sql`select * from inrichting_geschiedenis`.execute(trx));
      await weigert(() => sql`update melding set team = ${OOST}`.execute(trx));
    });
  });
});

/**
 * In een draaiende omgeving kan een andere test een keuze, een overdracht of een toewijzing zonder reden hebben achtergelaten (LES-0011); hier telt
 * alleen het schema. Migratie 0081 verruimt een constraint van 0075, en gaat dus eerst terug.
 */
async function zonderKeuzeOfOverdracht(trx: Transaction<Schema>): Promise<void> {
  await sql`update gemeente_instelling set wmo_team = 'standaard'`.execute(trx);
  await sql`set local session_replication_role = replica`.execute(trx);
  await sql`delete from toewijzing where naar_team is not null or (soort = 'herverdelen' and reden is null)`.execute(
    trx,
  );
  await sql`delete from jeugdtoewijzing where aanvraag in
    (select aanvraag from jeugdtoewijzing where naar_team is not null)`.execute(trx);
  await sql`set local session_replication_role = origin`.execute(trx);
  await m0081.down(trx);
}

describe('migratie 0075: heen en terug', () => {
  it('up mag twee keer; down weigert na een keuze of een overdracht, en mag anders twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderKeuzeOfOverdracht(trx);
      await m0075.up(trx);
      await m0075.up(trx);
      // De keuze van een gemeente overleeft een nieuwe ronde.
      const metKeuze = await foutVan(trx, async () => {
        await sql`update gemeente_instelling set wmo_team = ${OOST}`.execute(trx);
        await m0075.up(trx);
        expect((await sql<{ wmo_team: string }>`select wmo_team from gemeente_instelling`.execute(trx)).rows).toEqual([
          { wmo_team: OOST },
        ]);
        await m0075.down(trx);
      });
      expect(metKeuze).toContain('de gemeente koos een ander team');
      const metOverdracht = async (opdracht: () => Promise<unknown>) =>
        foutVan(trx, async () => {
          await opdracht();
          await m0075.down(trx);
        });
      const overdracht = { van_team: JEUGD, naar_team: JEUGD_OOST, reden: 'te hoge belasting' };
      expect(await metOverdracht(wmo(trx, wmoOverdracht))).toContain('zaken naar een ander team');
      expect(await metOverdracht(jeugd(trx, 1, overdracht))).toContain('zaken naar een ander team');
    });
  });

  it('down zet alles terug zoals het was', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await zonderKeuzeOfOverdracht(trx);
      await m0075.down(trx);
      await m0075.down(trx);
      const kolommen = await sql<{ tabel: string }>`select table_name as tabel from information_schema.columns
        where column_name in ('wmo_team', 'van_team', 'naar_team')`.execute(trx);
      expect(kolommen.rows).toEqual([]);
      await jeugd(trx, 1, { consulent: 'jasmijn-0075' })();
      expect(await foutVan(trx, jeugd(trx, 2, { consulent: 'jelle-0075' }))).toContain('jeugdtoewijzing_reden_geldig');
      expect(await foutAls(trx, 'app_vlietdorp', () => sql`update melding set team = ${OOST}`.execute(trx))).toContain(
        'permission denied',
      );
      await m0075.up(trx);
    });
  });
});
