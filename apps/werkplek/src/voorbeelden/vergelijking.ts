import { type Vergelijking, vergelijkingSchema } from '../bff/dubbele';

// De vergelijking bij een mogelijke dubbele persoon, zoals de BFF haar geeft (`GET /api/meldingen/:id/taken/:taak/vergelijking`, R-006).

export const schema = vergelijkingSchema;

export const verhuisd: Vergelijking = {
  taak: 'T-2',
  voornamen: 'gelijk',
  postcode: 'verschilt',
  huisnummer: 'onbekend',
};
