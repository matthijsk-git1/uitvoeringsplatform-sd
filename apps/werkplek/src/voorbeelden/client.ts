import { type Cliënt, cliëntSchema } from '../bff/client';

// Van wie een Wmo-zaak is, zoals de API het de consulent van die zaak geeft (R-052 van wmo-melding). Een testinwoner; geen echt persoon.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = cliëntSchema;

export const kees: Cliënt = { naam: 'Kees de Hoop', geboortedatum: '1967-04-19' };

/** De gemeente kent de naam en de geboortedatum niet. */
export const onbekend: Cliënt = { naam: null, geboortedatum: null };
