import { type Gemeente, gemeentenSchema } from '../bff';

// De gemeenten op het startscherm (`GET /auth/gemeenten`).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = gemeentenSchema;

export const gemeenten: Gemeente[] = [
  { id: 'vlietdorp', naam: 'Vlietdorp' },
  { id: 'heuvelstad', naam: 'Heuvelstad' },
];
