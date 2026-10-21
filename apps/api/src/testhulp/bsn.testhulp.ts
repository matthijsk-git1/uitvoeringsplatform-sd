import { randomInt } from 'node:crypto';

// [Q] V11: de officiële test-BSN's staan nog niet in het bronregister. Tot dan maken tests
// synthetische nummers van negen cijfers die de elfproef niet halen en dus geen uitgegeven BSN
// kunnen zijn [A]. Een echt BSN komt zo nooit in een test.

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
