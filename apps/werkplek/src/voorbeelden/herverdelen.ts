import { type Herverdeeld, herverdeeldSchema } from '../bff/herverdelen';

// Voorbeelden van het antwoord op herverdelen (`POST /api/meldingen/:id/herverdelen`, R-010): alleen het ID van de
// melding en van de nieuwe consulent (I1). Bij `./teamwerkvoorraad.ts` en `./mijn-teams.ts`. De componenttests en
// het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export
// hier is een voorbeeld.

export const schema = herverdeeldSchema;

/** Melding M-2 van Fatima naar Daan, in Team Noord. */
export const naarDaan: Herverdeeld = { melding: 'M-2', consulent: 'C-20' };

/** Melding M-3, aan niemand toegewezen, naar Fatima. */
export const toegewezenAanFatima: Herverdeeld = { melding: 'M-3', consulent: 'C-15' };
