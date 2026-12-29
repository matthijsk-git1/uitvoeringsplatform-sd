import { type Beleidsgevolgen, beleidsgevolgenSchema } from '../bff/voorstellen';

// Voorbeeld van wat nieuw beleid verandert (`POST /api/beheer/inrichting/beleid/voorstellen/gevolgen`; R-080, ADR-0052). Verzonnen beleid.

export const schema = beleidsgevolgenSchema;

/** Na de laatste dag van het voorstel is er geen beleid. */
export const zonderBeleidErna: Beleidsgevolgen = {
  nu: {
    vrijgesteldPercentage: 10_000,
    draagkrachtpercentage: 3500,
    draagkrachtperiode: 12,
    drempelbedragToepassen: true,
    eigenDrempelbedrag: null,
    aanvraagtermijn: 3,
    bronnen: ['Beleidsregels bijzondere bijstand 2027 (synthetisch)'],
  },
  daarna: { vanaf: '2028-01-01', beleid: null },
};
