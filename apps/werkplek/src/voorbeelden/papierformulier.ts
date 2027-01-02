import { type Papierformulier, papierformulierSchema } from '../bff/papierenaanvraag';

// Wat er bij een dag van ontvangst hoort (`GET /api/inkomen/papieren-aanvragen/formulier/:dag`, R-097 van inkomen). Elke andere export dan `schema` is een
// voorbeeld.

export const schema = papierformulierSchema;

export const papierformulier: Papierformulier = {
  inkomensmaand: '2027-01-01',
  vermogensgrens: 826_500,
  vermogensgrensMetPartner: 1_653_000,
};
