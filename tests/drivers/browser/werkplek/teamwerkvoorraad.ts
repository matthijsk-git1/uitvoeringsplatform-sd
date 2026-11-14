import type { Werkvoorraadregel } from '../../../dsl/poorten.ts';

// De teamwerkvoorraad van de teamleider: de werkplek heeft er nog geen scherm voor.

export async function teamwerkvoorraad(): Promise<readonly Werkvoorraadregel[]> {
  // Staat zo'n scenario in ALLEEN_VIA_DE_API (tests/scenarios.ts), dan komt de browserrun hier niet.
  throw new Error('De werkplek heeft nog geen scherm voor de teamleider (besluiten-teamleider T7)');
}
