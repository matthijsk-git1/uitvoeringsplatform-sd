import { type EigenJeugdaanvraag, eigenJeugdaanvragenSchema } from '../bff';
import {
  jeugdaanvraag,
  jeugdaanvraagDoorgestuurd,
  jeugdaanvraagGesloten,
  jeugdaanvraagIngetrokken,
  jeugdaanvraagMetBesluit,
  jeugdaanvraagWachtOpAanvulling,
} from './jeugdaanvraag';

// De aanvragen voor jeugdhulp die een ouder deed (`GET /api/portaal/jeugd/aanvragen`, R-039).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenJeugdaanvragenSchema;

const { id, zaaknummer, voornaam, voorziening, datumVanOntvangst, beslissing, besluit, intrekking, einde } =
  jeugdaanvraag;

const aanvraag: EigenJeugdaanvraag = {
  id,
  zaaknummer,
  voornaam,
  voorziening,
  datumVanOntvangst,
  beslissing,
  besluit,
  intrekking,
  einde,
};

export const eigenJeugdaanvragen: EigenJeugdaanvraag[] = [aanvraag];

export const eigenJeugdaanvragenMetBesluit: EigenJeugdaanvraag[] = [
  { ...aanvraag, besluit: jeugdaanvraagMetBesluit.besluit },
];

export const eigenJeugdaanvragenIngetrokken: EigenJeugdaanvraag[] = [
  { ...aanvraag, intrekking: jeugdaanvraagIngetrokken.intrekking },
];

/** De gemeente sloot de ene zaak als dubbel (R-096) en stuurde de andere aanvraag door (R-095). */
export const eigenJeugdaanvragenMetEinde: EigenJeugdaanvraag[] = [
  { ...aanvraag, einde: jeugdaanvraagGesloten.einde },
  { ...aanvraag, id: 'JA-9', zaaknummer: '2026-000019', einde: jeugdaanvraagDoorgestuurd.einde },
];

/** De gemeente wacht op een aanvulling (R-094). */
export const eigenJeugdaanvragenWachtOpAanvulling: EigenJeugdaanvraag[] = [
  { ...aanvraag, beslissing: jeugdaanvraagWachtOpAanvulling.beslissing },
];

export const geenJeugdaanvragen: EigenJeugdaanvraag[] = [];
