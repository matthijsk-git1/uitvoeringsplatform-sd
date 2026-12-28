import { type Ingediend, ingediendSchema } from '../bff';

// De ontvangstbevestiging na het melden (`POST /api/portaal/meldingen`, R-008).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = ingediendSchema;

/** Gemeld op 7 november 2026: zes weken later valt op een zaterdag, dus het einde schuift naar maandag. */
export const ingediend: Ingediend = {
  id: 'M-2',
  zaaknummer: '2026-000002',
  meldingsdatum: '2026-11-07',
  bevestiging: {
    onderzoek: {
      einddatum: '2026-12-21',
      uitleg:
        'Het onderzoek moet uiterlijk op 21 december 2026 klaar zijn: zes weken na de melding van 7 november 2026 valt op een zaterdag, daarom schuift het einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1).',
    },
    persoonlijkPlan: {
      totEnMet: '2026-11-16',
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 16 november 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning: {
      uitleg:
        'U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art. 2.3.2 lid 3).',
    },
  },
};
