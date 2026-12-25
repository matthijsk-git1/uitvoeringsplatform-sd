import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type {
  Afwezigheidopslag,
  Afwezigheidtransacties,
  AfwezigheidVanConsulent,
} from '../../application/afwezigheid-bijhouden.js';
import { isTeamrol } from '../../domain/team.js';

// De tabel `afwezigheid` voor de teamleider (R-009; migraties 0008 en 0076). De app-rol voegt toe, zet de einddatum en verwijdert; het
// verdelen leest dezelfde tabel in `verdeel-opslag.ts`.

const perioden = (trx: Transaction<Schema>) =>
  trx.selectFrom('afwezigheid').select(['id', 'medewerker', 'van', 'tot_en_met']);

const uitRij = (rij: {
  id: string;
  medewerker: string;
  van: string;
  tot_en_met: string | null;
}): AfwezigheidVanConsulent => ({
  id: rij.id,
  medewerker: rij.medewerker,
  van: kalenderdatum(rij.van),
  totEnMet: rij.tot_en_met === null ? null : kalenderdatum(rij.tot_en_met),
});

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Afwezigheidopslag {
  return {
    // Allebei dezelfde sleutel als het beheer (`beheer-opslag.ts`).
    vergrendelTeam: async (team) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`verdelen:${team}`}, 0))`.execute(trx);
    },
    vergrendelMedewerker: async (medewerker) => {
      await sql`select pg_advisory_xact_lock(hashtextextended(${`medewerker:${medewerker}`}, 0))`.execute(trx);
    },
    teamrollenVan: async (team, medewerker) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('rol')
          .where('team', '=', team)
          .where('medewerker', '=', medewerker)
          .execute()
      )
        .map((r) => r.rol)
        .filter(isTeamrol),
    consulentenIn: async (team) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('medewerker')
          .where('team', '=', team)
          .where('rol', '=', 'consulent')
          .execute()
      ).map((r) => r.medewerker),
    afwezighedenVan: async (medewerkers) =>
      medewerkers.length === 0
        ? []
        : (
            await perioden(trx)
              .where('medewerker', 'in', [...medewerkers])
              .orderBy('van')
              .orderBy('id')
              .execute()
          ).map(uitRij),
    afwezigheid: async (id) => {
      const rij = await perioden(trx).where('id', '=', id).executeTakeFirst();
      return rij && uitRij(rij);
    },
    legVast: async ({ medewerker, van, totEnMet }) =>
      (
        await trx
          .insertInto('afwezigheid')
          .values({ medewerker, van, tot_en_met: totEnMet })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id,
    zetEinddatum: async (id, totEnMet) => {
      await trx.updateTable('afwezigheid').set({ tot_en_met: totEnMet }).where('id', '=', id).execute();
    },
    verwijder: async (id) => {
      await trx.deleteFrom('afwezigheid').where('id', '=', id).execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class AfwezigheidOpslag implements Afwezigheidtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Afwezigheidopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
