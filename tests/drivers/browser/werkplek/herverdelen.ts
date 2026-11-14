import type { Handeling } from './browser.ts';

// Herverdelen door de teamleider (R-010): de werkplek heeft er nog geen scherm voor. De handeling heeft al de
// signatuur van de DSL; het scherm vult hem hier in, zonder de klasse te wijzigen.

export const herverdeel: Handeling<'herverdeel'> = () => {
  // Staat zo'n scenario in ALLEEN_VIA_DE_API (tests/scenarios.ts), dan komt de browserrun hier niet.
  throw new Error('De werkplek heeft nog geen scherm voor de teamleider (besluiten-teamleider T7)');
};
