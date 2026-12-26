import { type InkomenToegewezen, inkomenToegewezenSchema } from '../bff/inkomen';

// Het antwoord op toewijzen (`POST /api/inkomen/aanvragen/:id/toewijzen`, R-072 van inkomen): alleen de twee ID's. Bij `./inkomensteams.ts`. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = inkomenToegewezenSchema;

export const naarIlona: InkomenToegewezen = { id: 'IA-1', consulent: 'I-2' };
