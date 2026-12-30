import { randomUUID } from 'node:crypto';
import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import * as m0085 from './migraties/0085-gebruikte-verdeelregel-ligt-vast.js';
import * as m0120 from './migraties/0120-verdeelregel-met-ingangsdag.js';
import type { Schema } from './schema.js';

// Migratie 0085 (R-009; ADR-0027, aanvulling 2026-12-25; AUD-097): een gebruikte versie van een verdeelregel ligt vast, ook voor de beheerrol. In
// een transactie die altijd teruggaat (LES-0011), op één test na: die heeft twee verbindingen nodig en gebruikt een eigen team.
const run = randomUUID().slice(0, 8);
const TEAM = `team-${run}`;
const REGEL = `VR-${run}`;
const MELDING = `M-${run}`;

let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

/** Een team met versie 1 (gebruikt) en versie 2 (nog niet), allebei met een wijk. Op wijk verdeelt niemand meer (R-082), maar oude versies hebben hun wijken nog. */
async function zetKlaar(trx: Kysely<Schema>): Promise<void> {
  await trx.insertInto('team').values({ id: TEAM, naam: 'Proefteam verdeelregel' }).execute();
  await trx
    .insertInto('verdeelregel')
    .values([1, 2].map((versie) => ({ id: REGEL, versie, team: TEAM, soort: 'caseload' })))
    .execute();
  await trx
    .insertInto('verdeelregel_wijk')
    .values([1, 2].map((versie) => ({ regel: REGEL, versie, wijkcode: 'W-NOORD', consulent: 'C-15' })))
    .execute();
  await trx.insertInto('melding').values({ id: MELDING, meldingsdatum: '2027-02-08', team: TEAM }).execute();
}

const wijsToe = (trx: Kysely<Schema>, versie: number) =>
  sql`insert into toewijzing (melding, consulent, tijdstip, soort, verdeelregel, verdeelregel_versie, actor)
    values (${MELDING}, 'C-15', '2027-02-08T09:00:00Z', 'verdeelregel', ${REGEL}, ${versie}, 'verdelen')`.execute(trx);

async function inTerugdraaiendeTransactie(stappen: (trx: Transaction<Schema>) => Promise<void>): Promise<void> {
  await expect(
    db.transaction().execute(async (trx) => {
      await zetKlaar(trx);
      await wijsToe(trx, 1);
      await stappen(trx);
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);
}

/** De fout van een opdracht, binnen een savepoint; leeg als het lukt. Wat lukte, gaat ook terug. */
async function foutVan(trx: Transaction<Schema>, opdracht: () => Promise<unknown>): Promise<string> {
  await sql`savepoint poging`.execute(trx);
  const fout = await opdracht().then(
    () => '',
    (f: unknown) => String(f),
  );
  await sql`rollback to savepoint poging`.execute(trx);
  return fout;
}

const WIJZIGINGEN: readonly (readonly [string, (versie: number) => string])[] = [
  ['de soort wijzigen', (v) => `update verdeelregel set soort = 'wijk' where id = '${REGEL}' and versie = ${v}`],
  [
    'een ander versienummer',
    (v) => `update verdeelregel set versie = ${v + 10} where id = '${REGEL}' and versie = ${v}`,
  ],
  ['een wijk erbij', (v) => `insert into verdeelregel_wijk values ('${REGEL}', ${v}, 'W-ZUID', 'C-16')`],
  [
    'een andere consulent',
    (v) => `update verdeelregel_wijk set consulent = 'C-16' where regel = '${REGEL}' and versie = ${v}`,
  ],
  ['een wijk eraf', (v) => `delete from verdeelregel_wijk where regel = '${REGEL}' and versie = ${v}`],
];

describe('migratie 0085: een gebruikte versie ligt vast', () => {
  it.each(WIJZIGINGEN)(
    '%s: niet bij een gebruikte versie, wel bij een versie die nog niet is gebruikt',
    async (naam, opdracht) => {
      await inTerugdraaiendeTransactie(async (trx) => {
        // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test, geen invoer
        expect(await foutVan(trx, () => sql.raw(opdracht(1)).execute(trx))).toContain(
          `versie 1 van verdeelregel ${REGEL} is gebruikt en ligt vast: maak een nieuwe versie (ADR-0027)`,
        );
        // Het versienummer staat ook bij de wijken; die sleutel houdt het tegen, gebruikt of niet.
        // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test, geen invoer
        const vrij = await foutVan(trx, () => sql.raw(opdracht(2)).execute(trx));
        if (naam === 'een ander versienummer') expect(vrij).toContain('verdeelregel_wijk_regel_fk');
        else expect(vrij).toBe('');
      });
    },
  );

  it('weghalen: een gebruikte versie niet, een ongebruikte versie met haar wijken wel', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      const weg = (versie: number) => async () => {
        await sql`delete from verdeelregel_wijk where regel = ${REGEL} and versie = ${versie}`.execute(trx);
        await sql`delete from verdeelregel where id = ${REGEL} and versie = ${versie}`.execute(trx);
      };
      expect(await foutVan(trx, weg(1))).toContain('ligt vast');
      expect(await foutVan(trx, weg(2))).toBe('');
      // Zonder wijken houdt de regel zelf het ook tegen.
      await sql`insert into verdeelregel (id, versie, team, soort) values (${REGEL}, 3, ${TEAM}, 'caseload')`.execute(
        trx,
      );
      await wijsToe(trx, 3);
      expect(
        await foutVan(trx, () => sql`delete from verdeelregel where id = ${REGEL} and versie = 3`.execute(trx)),
      ).toContain('ligt vast');
    });
  });

  it('een wijziging die niets verandert, mag; een nieuwe versie en stoppen met de regel ook', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      await sql`update verdeelregel set soort = soort where id = ${REGEL}`.execute(trx);
      await sql`update verdeelregel_wijk set consulent = consulent where regel = ${REGEL}`.execute(trx);
      await sql`insert into verdeelregel (id, versie, team, soort) values (${REGEL}, 3, ${TEAM}, 'geen')`.execute(trx);
      expect(
        await foutVan(trx, () =>
          sql`insert into verdeelregel (id, versie, team, soort) values (${REGEL}, 4, ${TEAM}, 'willekeurig')`.execute(
            trx,
          ),
        ),
      ).toContain('verdeelregel_soort_geldig');
    });
  });

  it('wijzigen terwijl het verdelen nog bezig is: de wijziging wacht, en wordt dan geweigerd', async () => {
    await zetKlaar(db);
    try {
      let wijziging: Promise<string> = Promise.resolve('niet geprobeerd');
      let klaar = false;
      await db.transaction().execute(async (trx) => {
        // Zoals `vergrendelTeam` in verdeel-opslag.ts.
        await sql`select pg_advisory_xact_lock(hashtextextended(${`verdelen:${TEAM}`}, 0))`.execute(trx);
        wijziging = sql`update verdeelregel_wijk set consulent = 'C-16' where regel = ${REGEL} and versie = 1`
          .execute(db)
          .then(
            () => 'gelukt',
            (f: unknown) => String(f),
          )
          .finally(() => {
            klaar = true;
          });
        await new Promise((verder) => setTimeout(verder, 300));
        expect(klaar).toBe(false);
        await wijsToe(trx, 1);
      });
      expect(await wijziging).toContain('ligt vast');
    } finally {
      await sql`delete from toewijzing where melding = ${MELDING}`.execute(db);
      await sql`delete from melding where id = ${MELDING}`.execute(db);
      await sql`delete from verdeelregel_wijk where regel = ${REGEL}`.execute(db);
      await sql`delete from verdeelregel where id = ${REGEL}`.execute(db);
      await sql`delete from team where id = ${TEAM}`.execute(db);
    }
  });

  it('up mag twee keer; down weigert zolang een team is gestopt, en mag anders twee keer', async () => {
    await inTerugdraaiendeTransactie(async (trx) => {
      // Een andere test kan voor zijn eigen team iets hebben gepland (LES-0011).
      await sql`delete from verdeelregel where geldt_van > now()`.execute(trx);
      await m0120.down(trx);
      await m0085.up(trx);
      await m0085.up(trx);
      // In een draaiende omgeving stopte het standaardteam misschien al met een regel (LES-0011); hier telt alleen het schema.
      await sql`update verdeelregel set soort = 'caseload' where soort = 'geen'`.execute(trx);
      expect(
        await foutVan(trx, async () => {
          await sql`insert into verdeelregel (id, versie, team, soort) values (${REGEL}, 3, ${TEAM}, 'geen')`.execute(
            trx,
          );
          await m0085.down(trx);
        }),
      ).toContain('stopte met zijn verdeelregel');
      await m0085.down(trx);
      await m0085.down(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test, geen invoer
      expect(await foutVan(trx, () => sql.raw(WIJZIGINGEN[0]?.[1](1) ?? '').execute(trx))).toBe('');
      await m0085.up(trx);
      // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste opdrachten uit deze test, geen invoer
      expect(await foutVan(trx, () => sql.raw(WIJZIGINGEN[0]?.[1](1) ?? '').execute(trx))).toContain('ligt vast');
    });
  });
});
