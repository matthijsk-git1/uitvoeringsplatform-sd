import { type Beleidsantwoord, type Beleidsoverzicht, beleidSchema } from '../bff/beleid';
import { beleidsvoorstel } from './beleidsvoorstel';
import { zonderBeleidErna } from './beleidsgevolgen';

// Voorbeelden van het beleid voor bijzondere bijstand, zoals de beheerder het ziet (`GET /api/beheer/inrichting/beleid`; R-080, ADR-0052). Alleen
// synthetische namen en verzonnen beleid.

export const schema = beleidSchema;

const GIJS = { id: '1a2b3c4d-0000-4000-8000-000000000025', naam: 'Gijs Synthetisch' };

const { nu } = zonderBeleidErna;
const beleidswens = beleidsvoorstel.beleid;

const beleid: Beleidsoverzicht = {
  perioden: [{ vanaf: '2027-02-01', totEnMet: '2027-12-31', beleid: nu }],
  landelijkDrempelbedrag: 18_100,
  versie: 6,
  voorstel: null,
  wijzigingen: [
    {
      tijdstip: '2026-12-20T09:00:00Z',
      door: null,
      ingangsdag: '2027-01-01',
      laatsteDag: '2027-12-31',
      bron: 'Beleidsregels bijzondere bijstand 2027 (synthetisch)',
      voorstel: null,
    },
  ],
  meer: false,
};

export const geldend: Beleidsantwoord = { beleid };
export const metVoorstel: Beleidsantwoord = { beleid: { ...beleid, voorstel: beleidsvoorstel } };

/** Het voorstel is goedgekeurd en gaat straks in. */
export const goedgekeurd: Beleidsantwoord = {
  beleid: {
    ...beleid,
    perioden: [
      { vanaf: '2027-02-01', totEnMet: '2027-02-28', beleid: nu },
      {
        vanaf: beleidswens.ingangsdag,
        totEnMet: beleidswens.laatsteDag,
        beleid: {
          vrijgesteldPercentage: 11_000,
          draagkrachtpercentage: 2550,
          draagkrachtperiode: 12,
          drempelbedragToepassen: true,
          eigenDrempelbedrag: 10_000,
          aanvraagtermijn: null,
          bronnen: [beleidswens.bron],
        },
      },
    ],
    versie: 12,
    voorstel: {
      ...beleidsvoorstel,
      status: 'goedgekeurd',
      afgehandeld: { tijdstip: '2027-02-16T09:00:00Z', door: GIJS, reden: null },
    },
    wijzigingen: [
      {
        tijdstip: '2027-02-16T09:00:00Z',
        door: GIJS,
        ingangsdag: beleidswens.ingangsdag,
        laatsteDag: beleidswens.laatsteDag,
        bron: beleidswens.bron,
        voorstel: { door: beleidsvoorstel.door, waarom: beleidsvoorstel.waarom },
      },
      ...beleid.wijzigingen,
    ],
  },
};

export const nogGeenBeleid: Beleidsantwoord = { beleid: { ...beleid, perioden: [], versie: 0, wijzigingen: [] } };
/** Een gemeente zonder bijzondere bijstand op dit platform. */
export const zonderInkomen: Beleidsantwoord = { beleid: null };
