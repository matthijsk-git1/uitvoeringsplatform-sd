import { type Werkvoorraad, werkvoorraadSchema } from '../bff/werkvoorraad';
import {
  nieuweRegel,
  regelInBehandeling,
  regelMetBeslistermijn,
  regelOnderzoekUitgevoerd,
  regelVandaag,
  regelVerstreken,
  regelZonderEinddatum,
} from './werkvoorraadregel';

// Voorbeelden van de werkvoorraad, zoals de BFF ze geeft (`GET /api/werkvoorraad`). Alleen synthetisch, met
// vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt
// elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = werkvoorraadSchema;

const peildatum = '2026-11-16';

/** Twee meldingen in de volgorde van de API: eerst de nieuwe, dan een in behandeling. */
export const werkvoorraad: Werkvoorraad = { peildatum, meldingen: [nieuweRegel, regelInBehandeling] };

/**
 * Vijf meldingen, elk met een andere termijnstatus (R-002), in de volgorde van de API: op einddatum (R-003), en een
 * uitgevoerd onderzoek onderaan (besluit 9, concept V-TS2).
 */
export const werkvoorraadMetAlleTermijnstatussen: Werkvoorraad = {
  peildatum,
  meldingen: [regelVerstreken, regelVandaag, nieuweRegel, regelInBehandeling, regelOnderzoekUitgevoerd],
};

/** Dezelfde 64 meldingen als in de proef van het designsysteem. Alleen M-4 verloopt vandaag. */
export const groteWerkvoorraad: Werkvoorraad = {
  peildatum,
  meldingen: [
    regelVerstreken,
    regelVandaag,
    nieuweRegel,
    ...Array.from({ length: 9 }, (_, i) => ({ ...nieuweRegel, id: `M-${101 + i}`, zaaknummer: `2026-000${101 + i}` })),
    regelInBehandeling,
    ...Array.from({ length: 50 }, (_, i) => ({
      ...regelInBehandeling,
      id: `M-${501 + i}`,
      zaaknummer: `2026-000${501 + i}`,
    })),
    regelOnderzoekUitgevoerd,
  ],
};

/** Eén nieuwe melding. */
export const werkvoorraadMetEenMelding: Werkvoorraad = { peildatum, meldingen: [nieuweRegel] };

/** Eén melding waarvan de einddatum niet te bepalen is, een week na de melding. */
export const werkvoorraadZonderEinddatum: Werkvoorraad = { peildatum: '2027-12-13', meldingen: [regelZonderEinddatum] };

/** Niets aan jou toegewezen. */
export const legeWerkvoorraad: Werkvoorraad = { peildatum, meldingen: [] };

/** Op 23 november 2026: een melding met een aanvraag, waar de beslistermijn loopt (R-027), en een zonder. */
export const werkvoorraadMetBeslistermijn: Werkvoorraad = {
  peildatum: '2026-11-23',
  meldingen: [regelMetBeslistermijn, { ...regelInBehandeling, resterendeDagen: 21 }],
};
