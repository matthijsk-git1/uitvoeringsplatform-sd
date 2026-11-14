import { type Werkvoorraad, werkvoorraadSchema } from '../bff/werkvoorraad';
import { nieuweRegel, regelInBehandeling, regelZonderEinddatum } from './werkvoorraadregel';

// Voorbeelden van de werkvoorraad, zoals de BFF ze geeft (`GET /api/werkvoorraad`). Alleen synthetisch, met
// vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt
// elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = werkvoorraadSchema;

const peildatum = '2026-11-16';

/** Twee meldingen in de volgorde van de API: eerst de nieuwe, dan een in behandeling. */
export const werkvoorraad: Werkvoorraad = { peildatum, meldingen: [nieuweRegel, regelInBehandeling] };

/** Eén nieuwe melding. */
export const werkvoorraadMetEenMelding: Werkvoorraad = { peildatum, meldingen: [nieuweRegel] };

/** Eén melding waarvan de einddatum niet te bepalen is, een week na de melding. */
export const werkvoorraadZonderEinddatum: Werkvoorraad = { peildatum: '2027-12-13', meldingen: [regelZonderEinddatum] };

/** Niets aan jou toegewezen. */
export const legeWerkvoorraad: Werkvoorraad = { peildatum, meldingen: [] };
