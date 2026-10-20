import type { Insertable } from 'kysely';
import type { AuditTabel } from '../database/schema.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import type { Doel } from '../wmo-melding/domain/doel.js';

/** Wie, wat, wanneer (database), gemeente en doel. Alleen interne ID's, geen persoonsgegevens. */
export interface AuditRegel {
  actor: string;
  handeling: string;
  objecttype: string;
  objectId: string;
  /** Een doel uit de gesloten lijst (R-005, ADR-0024). */
  doel: Doel;
}

/** De rij voor de audittabel; ook gebruikt waar een wijziging en de auditregel samen in één transactie gaan. */
export function auditrij(gemeente: GemeenteId, regel: AuditRegel): Insertable<AuditTabel> {
  return {
    gemeente,
    actor: regel.actor,
    handeling: regel.handeling,
    objecttype: regel.objecttype,
    object_id: regel.objectId,
    doel: regel.doel,
  };
}

/**
 * Schrijft naar de audittrail van één gemeente. Alleen schrijven: de app-rol mag de tabel niet
 * wijzigen of legen (ADR-0012, .claude/rules/security.md).
 */
export class Audittrail {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async schrijf(gemeente: GemeenteId, regel: AuditRegel): Promise<void> {
    await this.#databases.voor(gemeente).insertInto('audit').values(auditrij(gemeente, regel)).execute();
  }
}
