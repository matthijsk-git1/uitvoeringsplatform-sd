import { type Ik, ikSchema } from '../bff/ik';

// Voorbeelden van wie er is ingelogd, zoals de BFF ze geeft (`GET /auth/ik`). Alleen synthetisch. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = ikSchema;

export const consulent: Ik = { gemeente: 'vlietdorp', rollen: ['consulent'] };

export const teamleider: Ik = { gemeente: 'vlietdorp', rollen: ['teamleider'] };

/** Een teamleider die ook consulent is: de kop toont beide lijsten (T5). */
export const consulentEnTeamleider: Ik = { gemeente: 'heuvelstad', rollen: ['consulent', 'teamleider'] };

/** Een beheerder (R-023, ADR-0035): alleen die rol, nooit samen met een andere (BH2). */
export const beheerder: Ik = { gemeente: 'vlietdorp', rollen: ['beheerder'] };

/** Een medewerker zonder rol voor de werkplek; de API weigert dan elke melding. */
export const zonderRol: Ik = { gemeente: 'vlietdorp', rollen: [] };
