import { type Geregistreerd, geregistreerdSchema } from '../bff/contactmoment';
import { contactmomentAanInwoner } from './contactmoment';

// Een contactmoment dat als melding is geregistreerd, zoals de BFF het geeft
// (`POST /api/contactmomenten/:id/melding`, 201; GC-034). De meldingsdatum is de dag van het contactmoment (besluit
// B4), met de ontvangstbevestiging (R-008) zoals de API haar maakt voor 12 november 2026. Alleen synthetisch. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = geregistreerdSchema;

export const geregistreerdeMelding: Geregistreerd = {
  contactmoment: contactmomentAanInwoner.id,
  melding: 'e7f6a5b4-c3d2-4e1f-8a0b-c1d2e3f4a5b6',
  zaaknummer: '2026-000123',
  meldingsdatum: '2026-11-12',
  bevestiging: {
    regel: 'R-008',
    meldingsdatum: '2026-11-12',
    onderzoek: {
      einddatum: '2026-12-24',
      uitleg:
        'Het onderzoek moet uiterlijk op 24 december 2026 klaar zijn: zes weken na de melding van 12 november 2026 (Wmo 2015, art. 2.3.2).',
    },
    persoonlijkPlan: {
      totEnMet: '2026-11-19',
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 19 november 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning: {
      uitleg:
        'U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art. 2.3.2 lid 3).',
    },
    bronnen: ['B-001'],
  },
};
