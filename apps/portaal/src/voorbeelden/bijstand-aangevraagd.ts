import { MEDEWERKER_BEHANDELT } from '../../../api/src/inkomen/domain/ontvangstbevestiging';
import { type BijstandAangevraagd, bijstandAangevraagdSchema } from '../bff';

// De ontvangstbevestiging na het aanvragen van bijzondere bijstand (`POST /api/portaal/inkomen/aanvragen`, R-060 van inkomen; V-I1).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = bijstandAangevraagdSchema;

export const bijstandAangevraagd: BijstandAangevraagd = {
  id: 'IA-1',
  zaaknummer: '2027-000007',
  ontvangstbevestiging: {
    datumVanOntvangst: '2027-02-08',
    beslissing: {
      einddatum: '2027-04-05',
      uitleg:
        'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    },
    behandeling: null,
  },
};

/** Past niet in de route: een medewerker behandelt de aanvraag, zonder de reden (R-062; V-I16). */
export const bijstandAangevraagdBijMedewerker: BijstandAangevraagd = {
  ...bijstandAangevraagd,
  ontvangstbevestiging: { ...bijstandAangevraagd.ontvangstbevestiging, behandeling: { uitleg: MEDEWERKER_BEHANDELT } },
};
