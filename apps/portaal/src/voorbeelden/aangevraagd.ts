import { type Aangevraagd, aangevraagdSchema } from '../bff';
import { zaak } from './zaak';

// De ontvangstbevestiging na het aanvragen (`POST /api/portaal/meldingen/:id/aanvraag`, R-025).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = aangevraagdSchema;

export const aangevraagd: Aangevraagd = {
  id: 'A-1',
  melding: zaak.id,
  bevestiging: {
    aanvraagdatum: '2026-11-17',
    ontvangenOp: '2026-11-17T09:15:00.000Z',
    voorziening: { naam: 'hulp bij het huishouden' },
    beslistermijn: {
      einddatum: '2026-12-01',
      uitleg:
        'De gemeente beslist uiterlijk op 1 december 2026: twee weken na de aanvraag van 17 november 2026 (Wmo 2015, art. 2.3.5 lid 2).',
    },
  },
};
