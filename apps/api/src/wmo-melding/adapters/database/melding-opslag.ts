import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';

export interface MeldingRecord {
  id: string;
  /** JJJJ-MM-DD */
  meldingsdatum: string;
  /** Intern ID van de consulent. */
  toegewezenAan: string | null;
}

/** Opslag van meldingen; elke aanroep is gebonden aan één gemeente (ADR-0012). */
export class MeldingOpslag {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async opslaan(gemeente: GemeenteId, melding: MeldingRecord): Promise<void> {
    await this.#databases
      .voor(gemeente)
      .insertInto('melding')
      .values({ id: melding.id, meldingsdatum: melding.meldingsdatum, toegewezen_aan: melding.toegewezenAan })
      .execute();
  }

  async haal(gemeente: GemeenteId, id: string): Promise<MeldingRecord | undefined> {
    const rij = await this.#databases.voor(gemeente).selectFrom('melding').selectAll().where('id', '=', id).executeTakeFirst();
    return rij && { id: rij.id, meldingsdatum: rij.meldingsdatum, toegewezenAan: rij.toegewezen_aan };
  }

  /** De meldingen die aan deze consulent zijn toegewezen, in de database van de eigen gemeente. */
  async toegewezenAan(gemeente: GemeenteId, consulentId: string): Promise<MeldingRecord[]> {
    const rijen = await this.#databases
      .voor(gemeente)
      .selectFrom('melding')
      .selectAll()
      .where('toegewezen_aan', '=', consulentId)
      .execute();
    return rijen.map((rij) => ({ id: rij.id, meldingsdatum: rij.meldingsdatum, toegewezenAan: rij.toegewezen_aan }));
  }
}
