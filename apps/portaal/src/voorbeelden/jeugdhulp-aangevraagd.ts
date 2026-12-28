import { type JeugdhulpAangevraagd, jeugdhulpAangevraagdSchema } from '../bff';

// De ontvangstbevestiging na het aanvragen van jeugdhulp (`POST /api/portaal/jeugd/aanvragen`, R-038).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = jeugdhulpAangevraagdSchema;

export const jeugdhulpAangevraagd: JeugdhulpAangevraagd = {
  id: 'JA-1',
  zaaknummer: '2026-000041',
  ontvangstbevestiging: {
    datumVanOntvangst: '2026-11-16',
    beslissing: {
      einddatum: '2027-01-11',
      uitleg:
        'De gemeente beslist uiterlijk op 11 januari 2027: acht weken na de aanvraag van 16 november 2026 (Algemene wet bestuursrecht, art. 4:13).',
    },
    vertrouwenspersoon: {
      uitleg:
        'U en uw kind kunnen met vragen of klachten over jeugdhulp terecht bij een vertrouwenspersoon (Jeugdwet, art. 2.5). De gemeente vertelt u hoe u die bereikt.',
    },
    acuteNood: {
      uitleg:
        'Kan de hulp niet wachten? Wacht dan niet op het besluit, maar bel de gemeente. Is er direct gevaar? Bel 112.',
    },
  },
};
