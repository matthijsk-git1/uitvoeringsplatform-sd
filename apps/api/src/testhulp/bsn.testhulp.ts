import { randomInt } from 'node:crypto';
import { ONBEKEND_BSN } from '../personen/adapters/testinwoners.js';

// De nummers voor verzonnen personen in tests: de personen van de golden cases (Sam Jansen met `BSN-A`, Noor Meijer
// met `BSN-B`) en eigen personen van een test. Het zijn synthetische nummers van negen cijfers die de elfproef niet
// halen en dus geen uitgegeven BSN kunnen zijn [A]. Een echt BSN komt zo nooit in een test.
//
// [F] De testinwoners (de accounts in de realms) zijn sinds stap B2 personen uit de testset van RvIG en staan in
// `personen/adapters/testinwoners.ts`. Een nummer uit de testset staat alleen bij de persoon uit de testset (keuze 2
// van docs/ontwerp/plan-testgegevens-brp-v.md); daarom houden de verzonnen personen hier hun eigen nummers.
// [Q] Met de elfproef in `parseBsn` (stap B3) hebben deze nummers een andere bron nodig, zoals het onbekende BSN.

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

// Vaste nummers, als tekst: voor een token, een body of een verwachting; een use case krijgt `parseBsn(...)`. De namen
// volgen de plaatshouders van de golden cases (`BSN-A`, `BSN-B`). `testinwoners.test.ts` bewaakt dat geen van deze
// nummers bij een testinwoner hoort of de elfproef haalt.

/** `BSN-A` van de golden cases: het nummer van de eerste verzonnen persoon (Sam Jansen, P-1). */
export const TESTBSN_A: string = '111111111';
/** `BSN-B` van de golden cases: het nummer van de tweede verzonnen persoon. */
export const TESTBSN_B: string = '222222222';
/** Het nummer van een verzonnen inwoner die de gemeente van de test niet als persoon kent. */
export const TESTBSN_ANDERE_GEMEENTE: string = '333333333';
/** Een BSN dat geen gemeente kan kennen. */
export const TESTBSN_ONBEKEND: string = ONBEKEND_BSN;
