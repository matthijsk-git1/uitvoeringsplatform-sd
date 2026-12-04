import { type VoorkeurVanDeApi, voorkeurVanDeApiSchema } from '../bff';

// De keuze voor een e-mail als er een bericht klaarstaat (`GET` en `PUT /api/portaal/kennisgeving`, Awb 2:10,
// ADR-0031); een synthetisch adres.
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = voorkeurVanDeApiSchema;

export const kennisgeving: VoorkeurVanDeApi = {
  adres: 'kees.dehoop@example.org',
  wilKennisgeving: true,
  opnieuwInstellen: false,
};

/** Na een herstel uit een back-up: de keuze is misschien niet meer juist (KG9). */
export const kennisgevingNaHerstel: VoorkeurVanDeApi = { ...kennisgeving, opnieuwInstellen: true };
