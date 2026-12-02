import { randomInt } from 'node:crypto';
import { NUMMER_ZONDER_ELFPROEF, ONBEKEND_BSN } from '../personen/adapters/testinwoners.js';
import { haaltElfproef } from '../personen/domain/koppelen.js';

// De nummers voor verzonnen personen in tests: de personen van de golden cases (Sam Jansen met `BSN-A`, Noor Meijer
// met `BSN-B`) en eigen personen van een test. De testinwoners (de accounts in de realms) zijn personen uit de testset
// van RvIG en staan in `personen/adapters/testinwoners.ts`.
//
// [F] Sinds stap B3 (docs/ontwerp/plan-testgegevens-brp-v.md) toetst `parseBsn` de elfproef. Een verzonnen persoon
// krijgt daarom een gereserveerd testnummer uit de lijst van RvIG (B-031): die nummers zijn in de Beheervoorziening
// BSN gemarkeerd en komen nooit in productie. We nemen ze uit de reeks die met 0000 begint.
// [F] Geteld op 2026-12-02: elk nummer van 000000012 tot en met 000004999 dat de elfproef haalt, staat in die lijst
// (453 nummers), zonder aantekening van gebruik, en geen ervan staat in de testset (B-030; in geen enkele kolom). Een
// nummer uit de testset staat zo alleen bij de persoon uit de testset (keuze 2 van het plan).

// Vaste nummers, als tekst: voor een token, een body of een verwachting; een use case krijgt `parseBsn(...)`. De namen
// volgen de plaatshouders van de golden cases (`BSN-A`, `BSN-B`). `testinwoners.test.ts` bewaakt dat ze de elfproef
// halen, in de reeks liggen en bij geen testinwoner horen.

/** `BSN-A` van de golden cases: het nummer van de eerste verzonnen persoon (Sam Jansen, P-1). */
export const TESTBSN_A: string = '000000012';
/** `BSN-B` van de golden cases: het nummer van de tweede verzonnen persoon. */
export const TESTBSN_B: string = '000000024';
/** Het nummer van een verzonnen inwoner die de gemeente van de test niet als persoon kent. */
export const TESTBSN_ANDERE_GEMEENTE: string = '000000036';
/** Het nummer van een verzonnen inwoner die nooit meldt: geen test maakt met dit nummer een persoon (LES-0011). */
export const TESTBSN_ZONDER_PERSOON: string = '000000048';
/** Een BSN dat geen gemeente kan kennen. */
export const TESTBSN_ONBEKEND: string = ONBEKEND_BSN;

/** Negen cijfers die de elfproef niet halen en dus geen BSN zijn: voor een test die een ongeldig nummer aanbiedt. */
export const TESTNUMMER_ZONDER_ELFPROEF: string = NUMMER_ZONDER_ELFPROEF;

/** De reeks voor een willekeurig testnummer: boven de vaste nummers hierboven, onder de nummers uit de testset. */
export const VRIJE_TESTNUMMERS = { van: 1000, tot: 4999 } as const;

/**
 * Een willekeurig gereserveerd testnummer zonder persoon: voor een test die door `parseBsn` gaat en een nummer nodig
 * heeft dat nog niet eerder is gebruikt. De reeks heeft 363 nummers; wie zeker wil zijn dat de database het nummer
 * nog niet kent, vraagt het na en kiest zo nodig opnieuw.
 */
export function willekeurigTestnummer(): string {
  for (;;) {
    const nummer = String(randomInt(VRIJE_TESTNUMMERS.van, VRIJE_TESTNUMMERS.tot + 1)).padStart(9, '0');
    if (haaltElfproef(nummer)) return nummer;
  }
}

/**
 * Een willekeurig nummer van negen cijfers dat de elfproef niet haalt en dus geen BSN is: voor een test die een
 * nummer in een tekst zet (lekt het in een log?) of rechtstreeks in de database schrijft, en per run een vers nummer
 * wil. Zo'n nummer gaat niet door `parseBsn`. De reeks gereserveerde testnummers is daar te klein voor.
 */
export function synthetischNummer(): string {
  for (;;) {
    const nummer = String(randomInt(1_000_000_000)).padStart(9, '0');
    if (!haaltElfproef(nummer)) return nummer;
  }
}
