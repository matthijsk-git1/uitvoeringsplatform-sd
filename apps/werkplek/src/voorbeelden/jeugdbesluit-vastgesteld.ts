import { type JeugdbesluitVastgesteld, jeugdbesluitVastgesteldSchema } from '../bff/jeugdbesluit';

// Het antwoord op vaststellen (`POST /api/jeugd/besluiten/:id/vaststellen`, R-043 van jeugd). Elke andere export dan `schema` is
// een voorbeeld.

export const schema = jeugdbesluitVastgesteldSchema;

export const jeugdbesluitBekendgemaakt: JeugdbesluitVastgesteld = {
  id: 'JA-1',
  dagtekening: '2027-02-22',
  bezwaarTot: '2027-04-05',
};

/** Per post: nog niet bekendgemaakt, dus nog geen laatste dag voor bezwaar. */
export const jeugdbesluitVastgesteldVoorPost: JeugdbesluitVastgesteld = {
  id: 'JA-1',
  dagtekening: '2027-02-22',
  bezwaarTot: null,
};
