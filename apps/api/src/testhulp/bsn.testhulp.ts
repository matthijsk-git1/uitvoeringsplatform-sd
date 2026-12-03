import { randomInt } from 'node:crypto';
import { alsBrpPersoon } from '../personen/adapters/gesimuleerde-brp.js';
import { NAAMGENOTEN, NUMMER_ZONDER_ELFPROEF, ONBEKEND_BSN, TESTINWONERS } from '../personen/adapters/testinwoners.js';
import { haaltElfproef } from '../personen/domain/koppelen.js';

// De nummers en personen voor tests.
//
// [F] De personen van de golden cases komen uit de testset van RvIG en staan in `personen/adapters/testinwoners.ts`
// (stap B4 van docs/ontwerp/plan-testgegevens-brp-v.md): Kees de Hoop (`BSN-A`) en Marieke Zaal (`BSN-B`), en voor
// GC-021 en GC-022 Paula Prins met haar naamgenoot. Een nummer uit de testset staat alleen bij de persoon uit de
// testset (keuze 2 van het plan).
// [F] Een test die een persoon nodig heeft die niemand kent, neemt een gereserveerd testnummer zonder persoon uit de
// lijst van RvIG (B-031), uit de reeks die met 0000 begint. Geteld op 2026-12-02: elk nummer van 000000012 tot en met
// 000004999 dat de elfproef haalt, staat in die lijst (453 nummers), zonder aantekening van gebruik, en geen ervan
// staat in de testset (B-030; in geen enkele kolom).

// Vaste nummers, als tekst: voor een token, een body of een verwachting; een use case krijgt `parseBsn(...)`.
// `testinwoners.test.ts` bewaakt de nummers.

/** `BSN-A` van de golden cases: het BSN van Kees de Hoop (P-1 in de meeste cases). */
export const TESTBSN_A: string = TESTINWONERS.kees.bsn;
/** `BSN-B` van de golden cases: het BSN van Marieke Zaal. */
export const TESTBSN_B: string = TESTINWONERS.marieke.bsn;
/** GC-021 en GC-022: Paula Prins, en haar naamgenoot met een eigen BSN en adres. */
export const TESTBSN_PAULA: string = NAAMGENOTEN.paula.bsn;
export const TESTBSN_NAAMGENOOT: string = NAAMGENOTEN.naamgenoot.bsn;

/** Naam, geboortedatum en adres zoals de BRP ze geeft, voor een persoon in een test. */
export const KEES_GEGEVENS = alsBrpPersoon(TESTINWONERS.kees);
export const MARIEKE_GEGEVENS = alsBrpPersoon(TESTINWONERS.marieke);
export const PAULA_GEGEVENS = alsBrpPersoon(NAAMGENOTEN.paula);
export const NAAMGENOOT_GEGEVENS = alsBrpPersoon(NAAMGENOTEN.naamgenoot);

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
 * nog niet kent, kiest uit `vrijeTestnummers()` een nummer dat er nog niet staat.
 */
export function willekeurigTestnummer(): string {
  for (;;) {
    const nummer = String(randomInt(VRIJE_TESTNUMMERS.van, VRIJE_TESTNUMMERS.tot + 1)).padStart(9, '0');
    if (haaltElfproef(nummer)) return nummer;
  }
}

/**
 * Alle gereserveerde testnummers in de vrije reeks (de nummers die de elfproef halen), oplopend. Voor een test die
 * rechtstreeks in een database schrijft die blijft staan: die kiest hieruit een nummer dat de database nog niet kent.
 */
export function vrijeTestnummers(): string[] {
  const nummers: string[] = [];
  for (let n = VRIJE_TESTNUMMERS.van; n <= VRIJE_TESTNUMMERS.tot; n += 1) {
    const nummer = String(n).padStart(9, '0');
    if (haaltElfproef(nummer)) nummers.push(nummer);
  }
  return nummers;
}

/**
 * Een willekeurig nummer van negen cijfers dat de elfproef niet haalt en dus geen BSN is: voor een test die een
 * nummer in een tekst zet (lekt het in een log?) of rechtstreeks in de database schrijft, en per run een vers nummer
 * wil. Zo'n nummer gaat niet door `parseBsn`, en sinds migratie 0022 ook niet in `persoon.bsn`. De reeks
 * gereserveerde testnummers is te klein voor een vers nummer per run.
 */
export function synthetischNummer(): string {
  for (;;) {
    const nummer = String(randomInt(1_000_000_000)).padStart(9, '0');
    if (!haaltElfproef(nummer)) return nummer;
  }
}
