import { type JeugdaanvraagIngetrokken, jeugdaanvraagIngetrokkenSchema } from '../bff/jeugdhandeling';

// Het antwoord op het vastleggen van een intrekking (`POST /api/jeugd/aanvragen/:id/intrekking`, R-049 van jeugd). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdaanvraagIngetrokkenSchema;

export const ingetrokkenMetBericht: JeugdaanvraagIngetrokken = {
  id: 'JA-1',
  ingetrokkenOp: '2027-03-12',
  weg: 'telefoon',
  kanaal: 'portaal',
};

export const ingetrokkenMetBrief: JeugdaanvraagIngetrokken = { ...ingetrokkenMetBericht, kanaal: 'post' };
