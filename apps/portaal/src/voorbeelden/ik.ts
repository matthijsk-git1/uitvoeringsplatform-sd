import { type Ik, ikSchema } from '../bff';

// Wie er is ingelogd, zoals de BFF van het portaal het geeft (`GET /auth/ik`): alleen een inwoner krijgt een sessie
// (ADR-0026), zonder BSN.
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = ikSchema;

export const inwoner: Ik = { gemeente: 'vlietdorp', rollen: ['inwoner'] };
