import type { Handeling } from './browser.ts';

// Het verslag (R-012, R-014, R-017): de werkplek heeft er nog geen scherm voor. Zo'n scenario staat in
// ALLEEN_VIA_DE_API (tests/scenarios.ts); komt de browserrun hier toch, dan faalt hij hardop. De handelingen
// hebben al de signatuur van de DSL; het scherm vult ze hier in, zonder de klasse te wijzigen.

const GEEN_SCHERM_VOOR_HET_VERSLAG = 'De werkplek heeft nog geen scherm voor het verslag (ALLEEN_VIA_DE_API)';

export const vulVerslagIn: Handeling<'vulVerslagIn'> = () => {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
};

export const verstrekVerslag: Handeling<'verstrekVerslag'> = () => {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
};

export const verwerkCorrectie: Handeling<'verwerkCorrectie'> = () => {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
};

export const neemCorrectieNietOver: Handeling<'neemCorrectieNietOver'> = () => {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
};

export const takenBij: Handeling<'takenBij'> = () => {
  throw new Error(GEEN_SCHERM_VOOR_HET_VERSLAG);
};
