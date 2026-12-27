import { type EigenBijstandsaanvraag, eigenBijstandsaanvragenSchema } from '../bff';
import { bijstandAangevraagd } from './bijstand-aangevraagd';

// De eigen aanvragen voor bijzondere bijstand (`GET /api/portaal/inkomen/aanvragen`, R-060 van inkomen).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenBijstandsaanvragenSchema;

export const eigenBijstandsaanvragen: EigenBijstandsaanvraag[] = [
  {
    id: bijstandAangevraagd.id,
    zaaknummer: bijstandAangevraagd.zaaknummer,
    ...bijstandAangevraagd.ontvangstbevestiging,
  },
];

export const geenBijstandsaanvragen: EigenBijstandsaanvraag[] = [];
