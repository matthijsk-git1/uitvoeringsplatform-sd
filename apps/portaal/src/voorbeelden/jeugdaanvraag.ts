import { type Jeugdaanvraag, jeugdaanvraagSchema } from '../bff';
import { jeugdhulpAangevraagd } from './jeugdhulp-aangevraagd';
import { eenKind } from './kinderen';

// Eén eigen aanvraag voor jeugdhulp (`GET /api/portaal/jeugd/aanvragen/:id`, R-039).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = jeugdaanvraagSchema;

const { datumVanOntvangst, beslissing, vertrouwenspersoon, acuteNood } = jeugdhulpAangevraagd.ontvangstbevestiging;

export const jeugdaanvraag: Jeugdaanvraag = {
  id: jeugdhulpAangevraagd.id,
  voornaam: eenKind[0]?.voornaam ?? '',
  voorziening: 'ambulante jeugdhulp',
  datumVanOntvangst,
  beslissing,
  hulpvraag: 'Mijn kind slaapt slecht en wil niet naar school. (synthetisch)',
  instemmingPortaal: true,
  vertrouwenspersoon,
  acuteNood,
};
