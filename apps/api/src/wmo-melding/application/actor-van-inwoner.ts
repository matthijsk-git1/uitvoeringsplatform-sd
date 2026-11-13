import type { Actortype } from '../../audit/audittrail.js';
import type { Inwoner } from './melding-indienen.js';

/** Wie de inwoner is in een auditregel: het ID en wat voor ID het is. */
export interface ActorVanInwoner {
  readonly actor: string;
  readonly actortype: Extract<Actortype, 'persoon' | 'inlog'>;
}

/**
 * De actor van een inwoner in de audit (ADR-0025, aanvulling 2026-11-12). Met een persoon in de gemeente het interne
 * ID van de persoon, met actortype `persoon`. Zonder persoon (nog niet bekend, of niet opgezocht) het interne ID van
 * de inlog, met actortype `inlog`. Nooit het BSN.
 */
export function actorVanInwoner(inwoner: Pick<Inwoner, 'id'>, persoon: string | undefined): ActorVanInwoner {
  return persoon === undefined ? { actor: inwoner.id, actortype: 'inlog' } : { actor: persoon, actortype: 'persoon' };
}

/** De inwoner zelf als object van een auditregel: het ID en wat voor ID het is. */
export interface InwonerAlsObject {
  readonly objecttype: 'persoon' | 'inlog';
  readonly objectId: string;
}

/**
 * De inwoner zelf als object in de audit (ADR-0025, aanvulling 2026-11-13). Met een persoon het interne ID van de
 * persoon, met objecttype `persoon`. Zonder persoon het interne ID van de inlog, met objecttype `inlog`. Zo zegt het
 * objecttype wat voor ID er staat, net als het actortype. Nooit het BSN.
 */
export function inwonerAlsObject(inwoner: Pick<Inwoner, 'id'>, persoon: string | undefined): InwonerAlsObject {
  return persoon === undefined
    ? { objecttype: 'inlog', objectId: inwoner.id }
    : { objecttype: 'persoon', objectId: persoon };
}
