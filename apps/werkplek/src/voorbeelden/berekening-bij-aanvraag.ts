import { type BerekeningBijAanvraag, berekeningBijAanvraagSchema } from '../bff/bijstandsbeoordeling';
import { deelZelfDragen, lopendePeriode } from './bijstandsberekening';
import { kopInBehandeling } from './bijstandszaakkop';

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
  draagkrachtNu: null,
  eerderVerbruik: [],
  zaakkop: kopInBehandeling,
};

export const vastgelegdeBerekening: BerekeningBijAanvraag = {
  ...nogGeenBerekening,
  volgnummer: 1,
  vastgelegdOp: '2027-02-17T13:20:00.000Z',
  berekening: deelZelfDragen,
};

export const verouderdeBerekening: BerekeningBijAanvraag = { ...vastgelegdeBerekening, verouderd: true };

/** V-I22: gerekend met wat een eerder besluit overliet; daarna verbruikte weer een ander besluit draagkracht. */
export const draagkrachtVeranderd: BerekeningBijAanvraag = {
  ...vastgelegdeBerekening,
  berekening: lopendePeriode,
  verouderd: true,
  draagkrachtNu: 5_000,
  eerderVerbruik: [
    { aanvraag: 'IA-3', zaaknummer: '2027-000003', bedrag: 35_000, herkomst: null },
    { aanvraag: 'IA-3', zaaknummer: '2027-000003', bedrag: 7_400, herkomst: 'nota van een bril' },
  ],
};
