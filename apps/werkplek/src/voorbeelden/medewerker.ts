import { type Medewerker, medewerkerSchema } from '../bff/medewerker';

// Voorbeelden van wie je bent volgens de API (`GET /api/ik`): het interne ID, de gemeente en de rollen. Alleen
// synthetisch. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door
// `schema`. Elke andere export hier is een voorbeeld.

export const schema = medewerkerSchema;

/** De consulent van de voorbeelden: eigenaar van de open taken bij `meldingInBehandeling` (`melding.ts`). */
export const consulentC15: Medewerker = { id: 'C-15', gemeente: 'vlietdorp', rollen: ['consulent'] };
