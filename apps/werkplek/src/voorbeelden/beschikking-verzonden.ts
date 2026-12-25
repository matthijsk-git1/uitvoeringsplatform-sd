import { type BeschikkingVerzonden, beschikkingVerzondenSchema } from '../bff/besluit';

// Het antwoord op het vastleggen van de verzending (`POST /api/meldingen/:id/beschikking/verzending`, R-030). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = beschikkingVerzondenSchema;

export const beschikkingVerzonden: BeschikkingVerzonden = {
  aanvraag: 'A-6',
  melding: 'M-6',
  verzondenOp: '2026-11-25',
  bezwaarTot: '2027-01-06',
  uitersteDatum: '2026-12-01',
  binnenBeslistermijn: true,
};
