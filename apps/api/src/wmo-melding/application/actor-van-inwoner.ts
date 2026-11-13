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
