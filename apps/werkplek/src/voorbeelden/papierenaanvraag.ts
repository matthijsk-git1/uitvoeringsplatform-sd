import { type Aanvrager, aanvragerSchema } from '../bff/papierenaanvraag';

// Wie er bij een BSN hoort (`POST /api/inkomen/aanvragers/opzoeken`, R-097 van inkomen). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = aanvragerSchema;

export const gevondenAanvrager: Aanvrager = {
  naam: 'Nora Synthetisch',
  geboortedatum: '1992-05-14',
  adres: 'Voorbeeldstraat 12, 1234 AB Vlietdorp',
};
