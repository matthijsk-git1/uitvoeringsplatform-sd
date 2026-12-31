import { type Kysely, sql, type Transaction } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import type { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { GebruikOpslag } from './adapters/database/gebruik-opslag.js';

// De tellers van R-087 in postgres, met de rechten van de toepassing (ADR-0054). In een transactie die altijd teruggaat (LES-0011). Synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const TEAM = 'gebruik-proef';
let db: Kysely<Schema>;

beforeAll(() => {
  db = beheerdatabase('vlietdorp');
});
afterAll(async () => {
  await db?.destroy();
});

class TerugDraaien extends Error {}

const inTransactie = async (werk: (trx: Transaction<Schema>, opslag: GebruikOpslag) => Promise<void>) =>
  expect(
    db.transaction().execute(async (trx) => {
      // Kysely start geen transactie in een transactie: het tellen draait mee in deze.
      const verbinding = {
        selectFrom: trx.selectFrom.bind(trx),
        transaction: () => ({ execute: (deel: (t: typeof trx) => unknown) => deel(trx) }),
      };
      await werk(trx, new GebruikOpslag({ voor: () => verbinding } as unknown as GemeenteDatabases));
      throw new TerugDraaien();
    }),
  ).rejects.toBeInstanceOf(TerugDraaien);

const alsToepassing = (trx: Transaction<Schema>) => sql`set local role app_vlietdorp`.execute(trx);

describe('de tellers in de database', () => {
  it('telt per week op, en haalt weg wat te oud is', async () => {
    await inTransactie(async (trx, opslag) => {
      await trx.updateTable('gemeente_instelling').set({ gebruik_tellen: true }).execute();
      await trx.deleteFrom('gebruiksteller').execute();
      await alsToepassing(trx);
      const begonnen = { soort: 'begonnen', onderwerp: 'besluit', bij: '' } as const;
      const gestopt = { soort: 'gestopt', onderwerp: 'besluit', bij: 'motivering' } as const;
      const tel = (teller: typeof begonnen | typeof gestopt, week: string, vanaf = '2025-01-06') =>
        opslag.telOp(vlietdorp, teller, kalenderdatum(week), kalenderdatum(vanaf));
      await tel(begonnen, '2025-11-17');
      await tel(begonnen, '2025-11-24');
      await tel(begonnen, '2026-12-28');
      await tel(begonnen, '2026-12-28');
      await tel(gestopt, '2026-12-28', '2025-11-24');

      expect(await trx.selectFrom('gebruiksteller').selectAll().orderBy('week').orderBy('soort').execute()).toEqual([
        { week: '2025-11-24', ...begonnen, aantal: 1 },
        { week: '2026-12-28', ...begonnen, aantal: 2 },
        { week: '2026-12-28', ...gestopt, aantal: 1 },
      ]);
    });
  });

  it('telt elke medewerker één keer, en alleen wie ooit inlogde', async () => {
    await inTransactie(async (trx, opslag) => {
      const eerst = await opslag.medewerkersMet(vlietdorp, 'jeugdteamleider');
      const teams = [TEAM, `${TEAM}-2`];
      await trx
        .insertInto('team')
        .values(teams.map((id) => ({ id, naam: id, domein: 'jeugd' })))
        .execute();
      const lid = (team: string, medewerker: string, rol = 'jeugdteamleider') => ({ team, medewerker, rol });
      await trx
        .insertInto('teamlid')
        .values([
          lid(TEAM, 'gebruik-1'),
          lid(`${TEAM}-2`, 'gebruik-1'),
          lid(TEAM, 'gebruik-2'),
          lid(TEAM, 'gebruik-nooit-ingelogd'),
          lid(TEAM, 'gebruik-3', 'jeugdconsulent'),
        ])
        .execute();
      await trx
        .insertInto('ooit_ingelogd')
        .values(['gebruik-1', 'gebruik-2', 'gebruik-3'].map((medewerker) => ({ medewerker })))
        .execute();
      await alsToepassing(trx);

      expect((await opslag.medewerkersMet(vlietdorp, 'jeugdteamleider')) - eerst).toBe(2);
    });
  });

  it('leest of de gemeente het aanzette', async () => {
    await inTransactie(async (trx, opslag) => {
      await trx.updateTable('gemeente_instelling').set({ gebruik_tellen: true }).execute();
      await alsToepassing(trx);
      expect(await opslag.staatAan(vlietdorp)).toBe(true);
    });
  });
});
