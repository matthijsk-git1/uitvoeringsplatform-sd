import { type Ingetrokken, ingetrokkenSchema } from '../bff/besluit';

// Het antwoord op het vastleggen van een intrekking (`POST /api/meldingen/:id/aanvraag/intrekking`, R-048). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = ingetrokkenSchema;

export const ingetrokkenMetBericht: Ingetrokken = {
  aanvraag: 'A-6',
  melding: 'M-6',
  ingetrokkenOp: '2026-11-20',
  weg: 'telefoon',
  kanaal: 'portaal',
};

export const ingetrokkenMetBrief: Ingetrokken = { ...ingetrokkenMetBericht, kanaal: 'post' };
