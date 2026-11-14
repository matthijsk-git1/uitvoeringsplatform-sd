import type { Werkvoorraad } from '../bff/werkvoorraad';
import { meldingInBehandeling, meldingZonderEinddatum, nieuweMelding } from './melding';

// Voorbeelden van de werkvoorraad, zoals de BFF ze geeft (`GET /api/werkvoorraad`). Alleen synthetisch, met
// vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt
// elk door het schema.

const peildatum = '2026-11-16';

/** Twee meldingen in de volgorde van de API: eerst de nieuwe, dan een in behandeling. */
export const werkvoorraad: Werkvoorraad = { peildatum, meldingen: [nieuweMelding, meldingInBehandeling] };

/** Eén nieuwe melding. */
export const werkvoorraadMetEenMelding: Werkvoorraad = { peildatum, meldingen: [nieuweMelding] };

/** Eén melding waarvan de einddatum niet te bepalen is. */
export const werkvoorraadZonderEinddatum: Werkvoorraad = { peildatum, meldingen: [meldingZonderEinddatum] };

/** Niets aan jou toegewezen. */
export const legeWerkvoorraad: Werkvoorraad = { peildatum, meldingen: [] };
