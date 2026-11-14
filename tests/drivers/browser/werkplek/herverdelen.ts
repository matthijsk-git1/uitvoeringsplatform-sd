import type { UitkomstHerverdelen } from '../../../dsl/poorten.ts';

// Herverdelen door de teamleider (R-010): de werkplek heeft er nog geen scherm voor.

export function herverdeel(): Promise<UitkomstHerverdelen> {
  // Staat zo'n scenario in ALLEEN_VIA_DE_API (tests/scenarios.ts), dan komt de browserrun hier niet.
  throw new Error('De werkplek heeft nog geen scherm voor de teamleider (besluiten-teamleider T7)');
}
