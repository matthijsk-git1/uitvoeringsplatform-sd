import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../../personen/domain/koppelen.js';

/**
 * Poort: de sleutel waarmee een ouder een kind kiest, zodat er geen BSN in een URL of een formulier staat (R-037;
 * ADR-0043, optie 2A). Ze zegt niets en geldt alleen voor deze ouder in deze gemeente. Ze geeft geen toegang: het gezag
 * wordt altijd opnieuw gevraagd.
 */
export interface Kindsleutels {
  sleutel(gemeente: GemeenteId, ouder: Bsn, kind: Bsn): string;
  past(sleutel: string, gemeente: GemeenteId, ouder: Bsn, kind: Bsn): boolean;
}
