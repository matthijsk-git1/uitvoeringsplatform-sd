import { type Gemeente, gemeentenSchema } from '../bff/gemeenten';

// Voorbeelden voor het startscherm: de gemeenten, zoals de BFF ze geeft (`GET /auth/gemeenten`). De twee
// synthetische gemeenten van de PoC. De componenttests en het schermenboek lezen dezelfde voorbeelden;
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = gemeentenSchema;

export const gemeenten: Gemeente[] = [
  { id: 'vlietdorp', naam: 'Vlietdorp' },
  { id: 'heuvelstad', naam: 'Heuvelstad' },
];
