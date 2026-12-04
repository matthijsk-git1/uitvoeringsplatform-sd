import { correctieGevraagdSchema } from '../bff';

// Een correctie gevraagd (`POST .../verslag/correcties`, R-017): het nieuwe verzoek staat open.
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = correctieGevraagdSchema;

export const correctieGevraagd = {
  correctieverzoek: 'CV-2',
  versie: 1,
  ingediendOp: '2026-10-29T09:30:00.000Z',
  status: 'open',
} as const;
