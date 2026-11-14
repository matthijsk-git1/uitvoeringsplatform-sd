import { type Ik, ikSchema } from '../bff/ik';

// Voorbeelden van wie er is ingelogd, zoals de BFF ze geeft (`GET /auth/ik`). Alleen synthetisch. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = ikSchema;

export const consulent: Ik = { gemeente: 'vlietdorp', rollen: ['consulent'] };

export const teamleider: Ik = { gemeente: 'vlietdorp', rollen: ['teamleider'] };
