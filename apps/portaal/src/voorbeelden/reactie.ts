import { reactieOpgeslagenSchema } from '../bff';

// De reactie op het verslag, zoals de BFF hem na het opslaan teruggeeft (`POST .../verslag/reactie`, R-015).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = reactieOpgeslagenSchema;

export const reactieOpgeslagen = {
  reactie: { verslag: 'klopt', oplossing: 'eens', aanvraag: 'wil aanvragen', tijdstip: '2026-10-29T09:00:00.000Z' },
} as const;
