import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { omTeVergelijken } from '../../../personen/adapters/database/personen-vergelijken.js';
import type { Taakopslag, Taaktransacties } from '../../application/taakopslag.js';
import { parseStatus } from '../../domain/status.js';
import { alsTaaksoort, TAAKSOORTEN } from '../../domain/taak.js';
import { nietVervallen } from './open-taak.js';
import { vertaalLockTimeout } from '../../../bezet/lock-timeout.js';

// Een taak afhandelen (ADR-0029, aanvulling 2026-12-05): in één transactie in de database van één gemeente. Eerst de
// lock op de melding, `for no key update` zoals bij het verslag (ADR-0033), dan de taak lezen en de afhandeling
// toevoegen. De app-rol voegt aan `taakafhandeling` alleen toe; de primaire sleutel op `taak` is het tweede slot.

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Taakopslag {
  return {
    vergrendelMelding: async (id) => {
      const rij = await trx
        .selectFrom('melding')
        .select(['id', 'zaaknummer', 'meldingsdatum', 'toegewezen_aan', 'status', 'team'])
        .where('id', '=', id)
        .forNoKeyUpdate()
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          zaaknummer: rij.zaaknummer,
          meldingsdatum: rij.meldingsdatum,
          toegewezenAan: rij.toegewezen_aan,
          status: parseStatus(rij.status),
          team: rij.team,
        }
      );
    },
    taak: async (melding, taak) => {
      const rij = await trx
        .selectFrom('taak')
        .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
        .select([
          'taak.id',
          'taak.soort',
          'taak.correctieverzoek',
          'taakafhandeling.afgehandeld_door',
          'taakafhandeling.tijdstip',
        ])
        .select((eb) => eb.not(nietVervallen(eb)).as('vervallen'))
        .where('taak.melding', '=', melding)
        .where('taak.id', '=', taak)
        .where('taak.soort', 'in', TAAKSOORTEN)
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          soort: alsTaaksoort(rij.soort),
          correctieverzoek: rij.correctieverzoek,
          afgehandeld:
            rij.afgehandeld_door === null || rij.tijdstip === null
              ? null
              : { door: rij.afgehandeld_door, tijdstip: new Date(rij.tijdstip).toISOString() },
          vervallen: Boolean(rij.vervallen),
        }
      );
    },
    dubbele: async (melding, taak) => {
      const rij = await trx
        .selectFrom('taak')
        .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
        .select(['taak.persoon', 'taak.kandidaat', 'taakafhandeling.taak as afgehandeld'])
        .where('taak.melding', '=', melding)
        .where('taak.id', '=', taak)
        .where('taak.soort', '=', 'mogelijke dubbele persoon')
        .executeTakeFirst();
      if (!rij?.persoon || !rij.kandidaat) return undefined;
      const persoon = await omTeVergelijken(trx, rij.persoon);
      const kandidaat = await omTeVergelijken(trx, rij.kandidaat);
      return (
        persoon &&
        kandidaat && { persoon, kandidaat: { ...kandidaat, id: rij.kandidaat }, afgehandeld: rij.afgehandeld !== null }
      );
    },
    handelAf: async (taak, door, tijdstip, reden) => {
      await trx
        .insertInto('taakafhandeling')
        .values({ taak, afgehandeld_door: door, tijdstip, reden: reden ?? null })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class TaakOpslag implements Taaktransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Taakopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
