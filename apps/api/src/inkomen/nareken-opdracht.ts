import { idVan, type Narekenverslag } from './application/berekeningen-narekenen.js';

// Wat het commando `narekenen` op het scherm zet (ADR-0048): aantallen, en alleen bij een verschil het ID van de berekening. Nooit een bedrag.

export const GEBRUIK = 'gebruik: narekenen-cli.js (zonder argumenten: alle gemeenten van deze omgeving)';

/** De regels van het verslag. `scripts/ci/test-inrichten.sh` leest de regel `klaar:`. */
export function narekenregels({ gelijk, anders }: Narekenverslag): string[] {
  return [
    ...anders.map((b) => `let op: berekening ${idVan(b)} geeft nu iets anders dan er is bewaard`),
    `klaar: gelijk ${gelijk}, anders ${anders.length}`,
  ];
}
