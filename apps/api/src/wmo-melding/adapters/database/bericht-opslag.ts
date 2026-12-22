import type { Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Bericht, Berichtenopslag, Berichttransacties } from '../../application/berichten.js';
import { BERICHTSOORTEN } from '../../domain/bericht.js';
import { moetOpnieuwInstellen } from '../../../kennisgeving/adapters/database/opnieuw-instellen.js';

// Berichten en de voorkeur voor een kennisgeving in één transactie per gemeente (R-021; ADR-0031). De
// app-rol voegt alleen toe; de laatste voorkeur telt.

function berichtUit(r: {
  id: string;
  persoon: string;
  melding: string | null;
  soort: string;
  inhoud: unknown;
  toegankelijk_op: Date | string;
}): Bericht {
  const soort = BERICHTSOORTEN.find((s) => s === r.soort);
  if (soort === undefined) throw new Error('Onbekende soort bericht in de database');
  return {
    id: r.id,
    persoon: r.persoon,
    melding: r.melding,
    soort,
    inhoud: r.inhoud,
    toegankelijkOp: new Date(r.toegankelijk_op).toISOString(),
  };
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Berichtenopslag {
  return {
    berichtenVan: async (persoon) =>
      (
        await trx
          .selectFrom('bericht')
          .selectAll()
          .where('persoon', '=', persoon)
          .orderBy('toegankelijk_op', 'desc')
          .orderBy('id')
          .execute()
      ).map(berichtUit),
    bericht: async (id) => {
      const rij = await trx.selectFrom('bericht').selectAll().where('id', '=', id).executeTakeFirst();
      return rij && berichtUit(rij);
    },
    laatsteVersie: async (verslag) =>
      (
        await trx
          .selectFrom('verslagversie')
          .select((eb) => eb.fn.max('versie').as('versie'))
          .where('verslag', '=', verslag)
          .executeTakeFirst()
      )?.versie ?? undefined,
    voorkeur: async (persoon) => {
      const rij = await trx
        .selectFrom('kennisgevingvoorkeur')
        .select(['adres', 'wil_kennisgeving'])
        .where('persoon', '=', persoon)
        .orderBy('tijdstip', 'desc')
        .orderBy('id', 'desc')
        .executeTakeFirst();
      return rij && { adres: rij.adres, wilKennisgeving: rij.wil_kennisgeving };
    },
    voegVoorkeurToe: async (persoon, voorkeur, tijdstip) => {
      await trx
        .insertInto('kennisgevingvoorkeur')
        .values({ persoon, adres: voorkeur.adres, wil_kennisgeving: voorkeur.wilKennisgeving, tijdstip })
        .execute();
    },
    moetOpnieuwInstellen: async (persoon) => moetOpnieuwInstellen(trx, persoon),
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class BerichtOpslag implements Berichttransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Berichtenopslag) => Promise<T>): Promise<T> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute((trx) => werk(opslagIn(trx, gemeente)));
  }
}
