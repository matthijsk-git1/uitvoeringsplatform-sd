import { type JeugdbesluitVerzonden, jeugdbesluitVerzondenSchema } from '../bff/jeugdbesluit';

// Het antwoord op het vastleggen van de verzending (`POST /api/jeugd/aanvragen/:id/besluit/verzending`, R-043 van jeugd). Elke
// andere export dan `schema` is een voorbeeld.

export const schema = jeugdbesluitVerzondenSchema;

export const jeugdbesluitVerzonden: JeugdbesluitVerzonden = {
  id: 'JA-1',
  verzondenOp: '2027-02-23',
  bezwaarTot: '2027-04-06',
};
