import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Verslagopslag, Verslagtransacties } from '../../application/verslagopslag.js';
import { parseStatus } from '../../domain/status.js';
import { type Letter, LETTERS } from '../../domain/verslag.js';

// Het verslag in één transactie per gemeente (ADR-0028). Het concept wordt vervangen met een upsert per
// onderwerp: de app-rol mag het concept bijwerken, maar niets verwijderen.

function alsLetter(waarde: string): Letter {
  const letter = LETTERS.find((l) => l === waarde);
  if (letter === undefined) throw new Error(`Onbekend onderwerp in de database: ${JSON.stringify(waarde)}`);
  return letter;
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Verslagopslag {
  return {
    haalMelding: async (id) => {
      const rij = await trx
        .selectFrom('melding')
        .select(['id', 'meldingsdatum', 'toegewezen_aan', 'status', 'team'])
        .where('id', '=', id)
        .executeTakeFirst();
      return (
        rij && {
          id: rij.id,
          meldingsdatum: rij.meldingsdatum,
          toegewezenAan: rij.toegewezen_aan,
          status: parseStatus(rij.status),
          team: rij.team,
        }
      );
    },
    verslagVan: async (melding) =>
      (await trx.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirst())?.id,
    maakVerslag: async (nieuwId, melding) => {
      await trx
        .insertInto('verslag')
        .values({ id: nieuwId, melding })
        .onConflict((oc) => oc.column('melding').doNothing())
        .execute();
      const rij = await trx.selectFrom('verslag').select('id').where('melding', '=', melding).executeTakeFirstOrThrow();
      return rij.id;
    },
    concept: async (verslag) => {
      const kop = await trx
        .selectFrom('verslagconcept')
        .select(['bijgewerkt', 'bijgewerkt_door'])
        .where('verslag', '=', verslag)
        .executeTakeFirst();
      if (kop === undefined) return undefined;
      const onderwerpen = await trx
        .selectFrom('conceptonderwerp')
        .select(['letter', 'inhoud', 'niet_van_toepassing_reden', 'herkomst'])
        .where('verslag', '=', verslag)
        .orderBy('letter')
        .execute();
      return {
        verslag,
        bijgewerkt: new Date(kop.bijgewerkt).toISOString(),
        bijgewerktDoor: kop.bijgewerkt_door,
        onderwerpen: onderwerpen.map((o) => ({
          letter: alsLetter(o.letter),
          inhoud: o.inhoud,
          nietVanToepassingReden: o.niet_van_toepassing_reden,
          herkomst: o.herkomst,
        })),
      };
    },
    bewaarConcept: async (verslag, bijgewerkt, door, onderwerpen) => {
      await trx
        .insertInto('verslagconcept')
        .values({ verslag, bijgewerkt, bijgewerkt_door: door })
        .onConflict((oc) => oc.column('verslag').doUpdateSet({ bijgewerkt, bijgewerkt_door: door }))
        .execute();
      await trx
        .insertInto('conceptonderwerp')
        .values(
          onderwerpen.map((o) => ({
            verslag,
            letter: o.letter,
            inhoud: o.inhoud,
            niet_van_toepassing_reden: o.nietVanToepassingReden,
            herkomst: o.herkomst,
          })),
        )
        .onConflict((oc) =>
          oc.columns(['verslag', 'letter']).doUpdateSet((eb) => ({
            inhoud: eb.ref('excluded.inhoud'),
            niet_van_toepassing_reden: eb.ref('excluded.niet_van_toepassing_reden'),
            herkomst: eb.ref('excluded.herkomst'),
          })),
        )
        .execute();
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class VerslagOpslag implements Verslagtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute((trx) => werk(opslagIn(trx, gemeente)));
  }
}
