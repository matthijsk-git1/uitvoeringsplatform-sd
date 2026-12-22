import type { Insertable } from 'kysely';
import type { AuditTabel } from '../database/schema.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import type { Doel } from '../autorisatie/domain/doel.js';

/**
 * Wat voor actor (ADR-0025, 3A): een medewerker (`sub` uit het token), een persoon (intern ID van de
 * persoon, nooit het BSN), de systeemactor, of beheer (alleen de beheerscripts, via de standaardwaarde).
 * Een inwoner die nog geen persoon is in de gemeente: `inlog`, met het interne ID van de inlog (`sub`)
 * (ADR-0025, aanvulling 2026-11-12; migratie 0019). Regels van vóór 0019 zijn gemengd: daar kan bij
 * `persoon` ook het ID van een inlog staan.
 */
export type Actortype = 'medewerker' | 'persoon' | 'systeem' | 'inlog';

/** Wie, wat, wanneer (database), gemeente en doel. Alleen interne ID's, geen persoonsgegevens. */
export interface AuditRegel {
  actor: string;
  actortype: Actortype;
  handeling: string;
  objecttype: string;
  objectId: string;
  /** Een doel uit de gesloten lijst (R-005, ADR-0024). */
  doel: Doel;
  /**
   * Het interne ID van het kind voor wie een ouder handelt (ADR-0043, optie 3A). Nooit een BSN. Weglaten als niemand
   * namens iemand handelt, zoals overal bij de Wmo.
   */
  namens?: string;
}

/** De rij voor de audittabel; ook gebruikt waar een wijziging en de auditregel samen in één transactie gaan. */
export function auditrij(gemeente: GemeenteId, regel: AuditRegel): Insertable<AuditTabel> {
  return {
    gemeente,
    actor: regel.actor,
    actortype: regel.actortype,
    handeling: regel.handeling,
    objecttype: regel.objecttype,
    object_id: regel.objectId,
    doel: regel.doel,
    ...(regel.namens !== undefined && { namens: regel.namens }),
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
