import { type EigenMelding, eigenMeldingenSchema } from '../bff';
import { ingediend } from './ingediend';
import { oudeZaak, zaak } from './zaak';

// Mijn zaken (`GET /api/portaal/meldingen`): de meldingen waarin de inwoner cliënt is, nieuwste eerst.
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenMeldingenSchema;

/** De nieuwe melding en een in behandeling. */
export const eigenMeldingen: EigenMelding[] = [
  {
    id: ingediend.id,
    zaaknummer: ingediend.zaaknummer,
    meldingsdatum: ingediend.meldingsdatum,
    status: 'nieuw',
    onderzoekstermijn: ingediend.bevestiging.onderzoek,
  },
  {
    id: zaak.id,
    zaaknummer: zaak.zaaknummer,
    meldingsdatum: zaak.meldingsdatum,
    status: zaak.status,
    onderzoekstermijn: zaak.onderzoekstermijn,
  },
];

/** Met een oude zaak erbij, waarvan de termijn niet te bepalen is (#505). */
export const metOudeMelding: EigenMelding[] = [
  ...eigenMeldingen,
  {
    id: oudeZaak.id,
    zaaknummer: oudeZaak.zaaknummer,
    meldingsdatum: oudeZaak.meldingsdatum,
    status: oudeZaak.status,
    onderzoekstermijn: oudeZaak.onderzoekstermijn,
  },
];

export const geenMeldingen: EigenMelding[] = [];
