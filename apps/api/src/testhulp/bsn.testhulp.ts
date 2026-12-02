import { randomInt } from 'node:crypto';
import { ONBEKEND_BSN, TESTINWONERS } from '../personen/adapters/testinwoners.js';

// [Q] V11 is beantwoord (B-030, B-031), maar nog niet gebouwd: zie docs/ontwerp/plan-testgegevens-brp-v.md, stap B2
// en B3. Tot dan maken tests synthetische nummers van negen cijfers die de elfproef niet halen en dus geen uitgegeven
// BSN kunnen zijn [A]. Een echt BSN komt zo nooit in een test.

function elfproef(cijfers: readonly number[]): number {
  return cijfers.slice(0, 8).reduce((som, c, i) => som + (9 - i) * c, 0) - (cijfers[8] ?? 0);
}

/** Een willekeurig nummer van negen cijfers dat de elfproef niet haalt. */
export function synthetischNummer(): string {
  for (;;) {
    const cijfers = Array.from({ length: 9 }, () => randomInt(10));
    if (elfproef(cijfers) % 11 !== 0) return cijfers.join('');
  }
}

// De BSN's van de testinwoners (`personen/adapters/testinwoners.ts`), als tekst: voor een token, een body of een
// verwachting; een use case krijgt `parseBsn(...)`. De namen volgen de plaatshouders van de golden cases (`BSN-A`,
// `BSN-B`) en niet de accounts, zodat een test niet verandert als een testinwoner een andere naam krijgt.

/** `BSN-A`: de eerste testinwoner van Vlietdorp. */
export const TESTBSN_A: string = TESTINWONERS.sam.bsn;
/** `BSN-B`: de tweede testinwoner van Vlietdorp. */
export const TESTBSN_B: string = TESTINWONERS.noor.bsn;
/** De testinwoner van Heuvelstad: Vlietdorp kent deze persoon niet. */
export const TESTBSN_ANDERE_GEMEENTE: string = TESTINWONERS.lotte.bsn;
/** Een BSN dat geen gemeente kan kennen. */
export const TESTBSN_ONBEKEND: string = ONBEKEND_BSN;
