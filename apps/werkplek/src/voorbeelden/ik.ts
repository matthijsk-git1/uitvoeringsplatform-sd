import type { Ik } from '../bff/ik';

// Voorbeelden van wie er is ingelogd, zoals de BFF ze geeft (`GET /auth/ik`). Alleen synthetisch. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door het schema.

export const consulent: Ik = { gemeente: 'vlietdorp', rollen: ['consulent'] };

export const teamleider: Ik = { gemeente: 'vlietdorp', rollen: ['teamleider'] };
