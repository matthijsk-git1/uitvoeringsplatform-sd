import { planOntvangenSchema } from '../bff';

// Het persoonlijk plan is ontvangen (`POST /api/portaal/meldingen/:id/persoonlijk-plan`, R-020).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = planOntvangenSchema;

export const planOntvangen = { ontvangenOp: '2026-10-29T14:00:00.000Z' } as const;
