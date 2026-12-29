import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../../raadplegingen/domain/raadpleging.js';
import { parseTeamrol } from '../../../wmo-melding/domain/team.js';
import type { Vernietigingsoordeel } from '../../domain/vernietigingslijst.js';
import type { Vernietigingslijstopslag, Vernietigingslijsttransacties } from '../../application/vernietigingslijst.js';
import { BEKENDGEMAAKT_OP, leesCategorieen, leesZaken } from './bewaring-opslag.js';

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
      const { rows } = await sql<{ melding: string; zaaknummer: string; bekendgemaakt_op: string }>`
        select z.melding, z.zaaknummer, z.bekendgemaakt_op
        from (
          select m.id as melding, m.zaaknummer, ${BEKENDGEMAAKT_OP} as bekendgemaakt_op
          from melding m
          where m.status = 'afgerond' and m.team = any(${[...teams]})) z
        where z.bekendgemaakt_op is not null
        order by z.melding`.execute(trx);
      return rows.map((r) => ({
        melding: r.melding,
        zaaknummer: r.zaaknummer,
        bekendgemaaktOp: kalenderdatum(r.bekendgemaakt_op),
      }));
    },
    categorieen: () => leesCategorieen(trx, 'wmo'),
    vergrendelMelding: async (id) =>
      trx.selectFrom('melding').select(['team', 'zaaknummer']).where('id', '=', id).forNoKeyUpdate().executeTakeFirst(),
    teamrollenVan: async (team, medewerker) =>
      (
        await trx
          .selectFrom('teamlid')
          .select('rol')
          .where('team', '=', team)
          .where('medewerker', '=', medewerker)
          .execute()
      ).map((r) => parseTeamrol(r.rol)),
    zaken: (meldingen) => leesZaken(trx, gemeente, meldingen),
    oordelen: async (meldingen) => {
      const rijen = await trx
        .selectFrom('vernietigingsoordeel')
        .select(['zaak', 'volgnummer', 'oordeel', 'einddatum', 'door', 'tijdstip', 'laatste_wijziging'])
        .where(sql<boolean>`zaak = any(${[...meldingen]})`)
        .orderBy('volgnummer')
        .execute();
      const perZaak = new Map<string, Vernietigingsoordeel[]>();
      for (const r of rijen) {
        const eerdere = perZaak.get(r.zaak) ?? [];
        eerdere.push({
          volgnummer: Number(r.volgnummer),
          // De check op de tabel laat alleen deze twee toe (migratie 0038).
          oordeel: r.oordeel as 'akkoord' | 'uitzondering',
          dag: kalenderdatum(datumInNederland(new Date(r.tijdstip).toISOString())),
          door: r.door,
          laatsteWijziging: kalenderdatum(r.laatste_wijziging),
          einddatum: r.einddatum === null ? null : kalenderdatum(r.einddatum),
        });
        perZaak.set(r.zaak, eerdere);
      }
      return perZaak;
    },
    uitzonderingen: async (volgnummers) => {
      const rijen = await trx
        .selectFrom('vernietigingsoordeel as o')
        .leftJoin('medewerker as m', 'm.id', 'o.door')
        .select(['o.volgnummer', 'o.reden', 'm.weergavenaam'])
        .where(sql<boolean>`o.volgnummer = any(${volgnummers.map(String)}::bigint[])`)
        .where('o.oordeel', '=', 'uitzondering')
        .execute();
      return new Map(rijen.map((r) => [Number(r.volgnummer), { reden: r.reden ?? '', door: r.weergavenaam }]));
    },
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
