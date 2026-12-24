import { type JeugdToegewezen, jeugdToegewezenSchema } from '../bff/jeugd';

// Het antwoord op toewijzen (`POST /api/jeugd/aanvragen/:id/toewijzen`, R-041 van jeugd): alleen de twee ID's. Bij
// `./jeugdteams.ts`. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdToegewezenSchema;

export const naarJelle: JeugdToegewezen = { id: 'JA-1', consulent: 'J-2' };
