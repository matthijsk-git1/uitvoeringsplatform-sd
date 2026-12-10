import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import { vertaalLockTimeout } from '../../../wmo-melding/adapters/database/lock-timeout.js';
import { meldingpoortIn } from '../../../wmo-melding/adapters/database/meldingpoort.js';
import { kalenderdatum } from '../../../wmo-melding/domain/kalenderdatum.js';
import type { Aanvraagopslag, Aanvraagtransacties, OpgeslagenAanvraag } from '../../application/aanvraagopslag.js';
import { WEGEN_BIJ_REGISTREREN, type Weg } from '../../domain/aanvraag.js';

// De aanvraag in één transactie per gemeente (R-025; ADR-0037). De app-rol voegt alleen toe (migratie 0029). De
// melding, de cliënt, de instemming en het bericht gaan via de poort van wmo-melding, in dezelfde transactie; deze
// adapter raakt de tabellen van de melding niet zelf aan.

function alsWeg(waarde: string): Weg {
  const weg = waarde === 'portaal' ? waarde : WEGEN_BIJ_REGISTREREN.find((w) => w === waarde);
  if (weg === undefined) throw new Error('Onbekende weg van een aanvraag in de database');
  return weg;
}

const tijdstip = (waarde: Date | null): string | null => (waarde === null ? null : new Date(waarde).toISOString());

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Aanvraagopslag {
  return {
    ...meldingpoortIn(trx),
    voorziening: (id) => trx.selectFrom('voorziening').select(['id', 'naam']).where('id', '=', id).executeTakeFirst(),
    aanvraagBij: async (melding): Promise<OpgeslagenAanvraag | undefined> => {
      const rij = await trx
        .selectFrom('aanvraag as a')
        .innerJoin('voorziening as v', 'v.id', 'a.voorziening')
        .select([
          'a.id',
          'a.melding',
          'a.aanvraagdatum',
          'a.weg',
          'a.ontvangen_op',
          'a.geregistreerd_op',
          'a.geregistreerd_door',
          'v.id as voorziening_id',
          'v.naam as voorziening_naam',
        ])
        .where('a.melding', '=', melding)
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          melding: rij.melding,
          voorziening: { id: rij.voorziening_id, naam: rij.voorziening_naam },
          aanvraagdatum: kalenderdatum(rij.aanvraagdatum),
          weg: alsWeg(rij.weg),
          ontvangenOp: tijdstip(rij.ontvangen_op),
          geregistreerdOp: tijdstip(rij.geregistreerd_op),
          geregistreerdDoor: rij.geregistreerd_door,
        }
      );
    },
    voegAanvraagToe: async (a) => {
      await trx
        .insertInto('aanvraag')
        .values({
          id: a.id,
          melding: a.melding,
          voorziening: a.voorziening.id,
          aanvraagdatum: a.aanvraagdatum,
          weg: a.weg,
          ontvangen_op: a.ontvangenOp,
          geregistreerd_op: a.geregistreerdOp,
          geregistreerd_door: a.geregistreerdDoor,
        })
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class AanvraagOpslag implements Aanvraagtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  /** Een `55P03` (lock_timeout) wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Aanvraagopslag) => Promise<T>): Promise<T> {
    return vertaalLockTimeout(() =>
      this.#databases
        .voor(gemeente)
        .transaction()
        .execute((trx) => werk(opslagIn(trx, gemeente))),
    );
  }
}
