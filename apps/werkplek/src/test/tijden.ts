// De tijden van de componenttests (LES-0018); `wachttijd.ts` zet ze in elk testbestand en legt ze uit.

/** De time-out van één test in Vitest. */
export const TIJD_PER_TEST_MS = 5000;

/** Hoe lang `findBy*` en `waitFor` hoogstens wachten; een seconde onder de tijd per test. */
export const WACHTTIJD_MS = TIJD_PER_TEST_MS - 1000;
