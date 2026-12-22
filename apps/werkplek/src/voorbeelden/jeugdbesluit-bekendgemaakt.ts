import { type JeugdbesluitBekendgemaakt, jeugdbesluitBekendgemaaktSchema } from '../bff/jeugdbesluit';

// Het antwoord op vaststellen (`POST /api/jeugd/besluiten/:id/vaststellen`, R-043 van jeugd). Elke andere export dan `schema` is
// een voorbeeld.

export const schema = jeugdbesluitBekendgemaaktSchema;

export const jeugdbesluitBekendgemaakt: JeugdbesluitBekendgemaakt = {
  id: 'JA-1',
  dagtekening: '2027-02-22',
  bezwaarTot: '2027-04-05',
};
