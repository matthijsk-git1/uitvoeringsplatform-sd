import { type BerekeningBijAanvraag, berekeningBijAanvraagSchema } from '../bff/bijstandsbeoordeling';
import { deelZelfDragen } from './bijstandsberekening';

// Voorbeelden van de laatst vastgelegde berekening bij een aanvraag (`GET /api/inkomen/aanvragen/:id/berekening`, R-067 van inkomen). Elke andere export
// dan `schema` is een voorbeeld.

export const schema = berekeningBijAanvraagSchema;

export const nogGeenBerekening: BerekeningBijAanvraag = {
  aanvraag: 'IA-1',
  zaaknummer: '2027-000007',
  volgnummer: 0,
  vastgelegdOp: null,
  berekening: null,
  verouderd: false,
};

export const vastgelegdeBerekening: BerekeningBijAanvraag = {
  ...nogGeenBerekening,
  volgnummer: 1,
  vastgelegdOp: '2027-02-17T13:20:00.000Z',
  berekening: deelZelfDragen,
};

export const verouderdeBerekening: BerekeningBijAanvraag = { ...vastgelegdeBerekening, verouderd: true };
