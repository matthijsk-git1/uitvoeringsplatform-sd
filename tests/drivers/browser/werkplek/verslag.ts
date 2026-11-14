import type { Taak, UitkomstAfhandelen, UitkomstVerstrekken } from '../../../dsl/poorten.ts';

// Het verslag (R-012, R-014, R-017): de werkplek heeft er nog geen scherm voor. Zo'n scenario staat in
// ALLEEN_VIA_DE_API (tests/scenarios.ts); komt de browserrun hier toch, dan faalt hij hardop.

const GEEN_SCHERM_VOOR_HET_VERSLAG = 'De werkplek heeft nog geen scherm voor het verslag (ALLEEN_VIA_DE_API)';

export function vulVerslagIn(): Promise<void> {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
}

export function verstrekVerslag(): Promise<UitkomstVerstrekken> {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
}

export function verwerkCorrectie(): Promise<UitkomstAfhandelen> {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
}

export function neemCorrectieNietOver(): Promise<UitkomstAfhandelen> {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
}

export function takenBij(): Promise<readonly Taak[]> {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
}
