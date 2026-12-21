import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { vertaalLockTimeout } from '../../../wmo-melding/adapters/database/lock-timeout.js';
import { kalenderdatum } from '../../../wmo-melding/domain/kalenderdatum.js';
import { datumInNederland } from '../../../wmo-melding/domain/raadpleging.js';
import { parseTeamrol } from '../../../wmo-melding/domain/team.js';
import type { Vernietigingslijstopslag, Vernietigingslijsttransacties } from '../../application/vernietigingslijst.js';
import { leesCategorieen, leesZaak } from './bewaring-opslag.js';

// De vernietigingslijst en het oordeel (R-035; ADR-0041, optie 1A; migratie 0038), in één transactie in de database
// van één gemeente. De lijst is er niet als tabel: de kandidaten zijn de afgeronde meldingen met een bekendgemaakte
// beschikking bij de teams van de teamleider, en de applicatielaag leidt per zaak af of ze erop staat. De lock op de
// melding is `for no key update`, zoals in meldingpoort.ts (ADR-0033). De app-rol voegt een oordeel toe en leest de
// oordelen; veranderen of verwijderen mag ze niet.

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Vernietigingslijstopslag {
  return {
    teamsAlsTeamleider: async (medewerker) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('team')
          .distinct()
          .where('medewerker', '=', medewerker)
          .where('rol', '=', 'teamleider')
          .orderBy('team')
          .execute()
      ).map((r) => r.team),
    kandidaten: async (teams) => {
      if (teams.length === 0) return [];
      const { rows } = await sql<{ melding: string; bekendgemaakt_op: string }>`
        select m.id as melding, min(bs.dagtekening) as bekendgemaakt_op
        from melding m
        join aanvraag av on av.melding = m.id
        join beschikking bs on bs.aanvraag = av.id
        where m.status = 'afgerond' and m.team = any(${[...teams]})
        group by m.id
        order by m.id`.execute(trx);
      return rows.map((r) => ({ melding: r.melding, bekendgemaaktOp: kalenderdatum(r.bekendgemaakt_op) }));
    },
    categorieen: () => leesCategorieen(trx),
    vergrendelMelding: async (id) =>
      trx.selectFrom('melding').select('team').where('id', '=', id).forNoKeyUpdate().executeTakeFirst(),
    teamrollenVan: async (team, medewerker) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('rol')
          .where('team', '=', team)
          .where('medewerker', '=', medewerker)
          .execute()
      ).map((r) => parseTeamrol(r.rol)),
    zaak: (melding) => leesZaak(trx, gemeente, melding),
    oordelen: async (melding) =>
      (
        await trx
          .selectFrom('vernietigingsoordeel')
          .select(['volgnummer', 'oordeel', 'einddatum', 'door', 'tijdstip', 'laatste_wijziging'])
          .where('zaak', '=', melding)
          .orderBy('volgnummer')
          .execute()
      ).map((r) => ({
        volgnummer: Number(r.volgnummer),
        // De check op de tabel laat alleen deze twee toe (migratie 0038).
        oordeel: r.oordeel as 'akkoord' | 'uitzondering',
        dag: kalenderdatum(datumInNederland(new Date(r.tijdstip).toISOString())),
        door: r.door,
        laatsteWijziging: kalenderdatum(r.laatste_wijziging),
        einddatum: r.einddatum === null ? null : kalenderdatum(r.einddatum),
      })),
    voegOordeelToe: async (o) => {
      await trx
        .insertInto('vernietigingsoordeel')
        .values({
          zaak: o.zaak,
          oordeel: o.oordeel,
          reden: o.reden,
          einddatum: o.einddatum,
          door: o.door,
          tijdstip: o.tijdstip,
          laatste_wijziging: o.laatsteWijziging,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class VernietigingslijstOpslag implements Vernietigingslijsttransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) op de melding wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Vernietigingslijstopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
