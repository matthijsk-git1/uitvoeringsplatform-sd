import { type Voorstel, type Voorstellen, voorstellenSchema } from '../bff/voorstellen';
import { zonderBeleidErna } from './beleidsgevolgen';
import { beleidsvoorstel } from './beleidsvoorstel';

// Voorbeelden van voorstellen, zoals de goedkeurder ze ziet (`GET /api/beheer/voorstellen`; R-079 en R-080, ADR-0052). Alleen synthetische namen.

export const schema = voorstellenSchema;

const BRAM = { id: '1a2b3c4d-0000-4000-8000-000000000024', naam: 'Bram Synthetisch' };
const GIJS = { id: '1a2b3c4d-0000-4000-8000-000000000025', naam: 'Gijs Synthetisch' };

const toetsUit = {
  nummer: 7,
  controle: 'toets',
  soort: 'uitzetten',
  ingangsdag: '2027-01-04',
  waarom: 'De proef met de toets op elk besluit is afgelopen.',
  door: BRAM,
  tijdstip: '2026-11-13T14:20:00Z',
  status: 'open',
  afgehandeld: null,
} as const satisfies Voorstel;

/** Een voorstel van een collega over een controle, een van jezelf, een over het beleid, en van eerder een van elke uitkomst die niet open is. */
export const voorstellen: Voorstellen = {
  open: [
    { ...toetsUit, aan: true, gepland: [], gevolgen: { vervalt: 3, eenPersoon: true, weerAan: null }, eigen: false },
    {
      ...toetsUit,
      nummer: 8,
      controle: 'alleen-voor-jezelf',
      soort: 'intrekken',
      ingangsdag: '2027-02-01',
      waarom: 'Inwoners melden vaak voor een familielid.',
      door: GIJS,
      aan: false,
      gepland: [{ ingangsdag: '2027-02-01', aan: true }],
      gevolgen: { vervalt: 0, eenPersoon: false, weerAan: null },
      eigen: true,
    },
    { ...beleidsvoorstel, gevolgen: zonderBeleidErna, eigen: false },
  ],
  eerder: [
    {
      ...toetsUit,
      nummer: 6,
      controle: 'andere-vaststeller',
      status: 'afgewezen',
      afgehandeld: {
        tijdstip: '2026-11-12T09:00:00Z',
        door: GIJS,
        reden: 'Eerst overleggen met het team dat besluiten vaststelt.',
      },
    },
    { ...toetsUit, nummer: 5, status: 'verlopen', ingangsdag: '2026-11-01' },
    {
      ...toetsUit,
      nummer: 4,
      controle: 'alleen-voor-jezelf',
      ingangsdag: '2026-10-01',
      status: 'goedgekeurd',
      afgehandeld: { tijdstip: '2026-09-20T09:00:00Z', door: GIJS, reden: null },
    },
    { ...toetsUit, nummer: 3, status: 'achterhaald' },
    { ...beleidsvoorstel, nummer: 2, status: 'achterhaald' },
  ],
  meer: false,
};

export const geenVoorstellen: Voorstellen = { open: [], eerder: [], meer: false };
