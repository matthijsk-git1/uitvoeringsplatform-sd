import { type Bijstandsaanvraag, bijstandsaanvraagSchema } from '../bff';
import { bijstandAangevraagd, bijstandAangevraagdBijMedewerker } from './bijstand-aangevraagd';
import { besluitVanDeRaad } from './bijstandsdocument';

// Eén eigen aanvraag voor bijzondere bijstand (`GET /api/portaal/inkomen/aanvragen/:id`, R-060 van inkomen; Nora uit V-I1). Het rekeningnummer
// is een voorbeeld uit het register van IBAN's (B-104).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = bijstandsaanvraagSchema;

export const bijstandsaanvraag: Bijstandsaanvraag = {
  id: bijstandAangevraagd.id,
  zaaknummer: bijstandAangevraagd.zaaknummer,
  ...bijstandAangevraagd.ontvangstbevestiging,
  leefvorm: 'alleen',
  inkomensmaand: '2027-01-01',
  maandinkomen: 144_805,
  getoondeGrens: 826_500,
  vermogen: null,
  rekeningnummer: 'NL91ABNA0417164300',
  instemmingPortaal: true,
  documenten: [],
};

export const bijstandsaanvraagMetBesluitVanDeRaad: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  documenten: [besluitVanDeRaad],
};

/** Woont samen en heeft vermogen boven de grens: een medewerker behandelt de aanvraag. De inwoner koos niet voor het portaal. */
export const bijstandsaanvraagBijMedewerker: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  behandeling: bijstandAangevraagdBijMedewerker.ontvangstbevestiging.behandeling,
  leefvorm: 'met partner',
  vermogen: 900_000,
  instemmingPortaal: false,
};
