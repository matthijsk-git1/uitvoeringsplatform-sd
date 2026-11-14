import { type Melding, meldingSchema } from '../bff/melding';
import { nieuweRegel, regelInBehandeling, regelZonderEinddatum } from './werkvoorraadregel';

// Voorbeelden van één melding, zoals de BFF ze geeft (`GET /api/meldingen/:id`): dezelfde meldingen als in de
// werkvoorraad. Wat een melding meer heeft dan een regel, komt hier bij. De componenttests en het schermenboek
// lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een
// voorbeeld.

export const schema = meldingSchema;

export const nieuweMelding: Melding = { ...nieuweRegel };

export const meldingInBehandeling: Melding = { ...regelInBehandeling };

export const meldingZonderEinddatum: Melding = { ...regelZonderEinddatum };
