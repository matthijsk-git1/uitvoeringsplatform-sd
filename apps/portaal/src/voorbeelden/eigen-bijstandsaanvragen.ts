import { type EigenBijstandsaanvraag, eigenBijstandsaanvragenSchema } from '../bff';
import { bijstandAangevraagd } from './bijstand-aangevraagd';
import { bijstandsaanvraagDieWacht } from './bijstandsaanvraag';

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
    beslissing: { ...bijstandAangevraagd.ontvangstbevestiging.beslissing, staatStil: false },
  },
];

/** De gemeente wacht op stukken: de termijn staat stil (R-061 en R-063). */
export const eigenBijstandsaanvragenDieWachten: EigenBijstandsaanvraag[] = [
  {
    id: bijstandAangevraagd.id,
    zaaknummer: bijstandAangevraagd.zaaknummer,
    ...bijstandAangevraagd.ontvangstbevestiging,
    beslissing: bijstandsaanvraagDieWacht.beslissing,
  },
];

export const geenBijstandsaanvragen: EigenBijstandsaanvraag[] = [];
