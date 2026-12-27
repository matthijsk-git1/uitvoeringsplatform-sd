import { type Aansluiting, aansluitingSchema } from '../bff/bijstandsbetaling';

// Voorbeelden van de aansluiting van bijzondere bijstand (`GET /api/inkomen/betalingen/aansluiting`, R-069 van inkomen). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = aansluitingSchema;

const n = (aantal: number, totaal: number) => ({ aantal, totaal });
const NIETS = n(0, 0);

/** Zes betalingen vrijgegeven: vier uitgevoerd, waarvan er een terugkwam, een zonder antwoord en een geweigerd. */
export const maart: Aansluiting = {
  maand: '2027-03-01',
  nogBezig: true,
  dagen: [
    {
      dag: '2027-03-01',
      vrijgegeven: n(4, 123_488),
      aangenomen: n(4, 123_488),
      uitgevoerd: NIETS,
      teruggeboekt: NIETS,
    },
    { dag: '2027-03-02', vrijgegeven: n(2, 24_596), aangenomen: NIETS, uitgevoerd: n(4, 123_488), teruggeboekt: NIETS },
    { dag: '2027-03-04', vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: NIETS, teruggeboekt: n(1, 4_996) },
  ],
  totaal: {
    vrijgegeven: n(6, 148_084),
    aangenomen: n(4, 123_488),
    uitgevoerd: n(4, 123_488),
    teruggeboekt: n(1, 4_996),
  },
  verschil: [
    { stand: 'onbekend', ...n(1, 19_600) },
    { stand: 'geweigerd', ...n(1, 4_996) },
    { stand: 'teruggeboekt', ...n(1, 4_996) },
  ],
  buitenHetSysteem: n(1, 4_996),
};

export const legeMaand: Aansluiting = {
  maand: '2027-02-01',
  nogBezig: false,
  dagen: [],
  totaal: { vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: NIETS, teruggeboekt: NIETS },
  verschil: [],
  buitenHetSysteem: NIETS,
};
