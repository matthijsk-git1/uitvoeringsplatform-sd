import { type Eindebrief, eindebriefSchema } from '../bff/zaakeinde';

// De bevestiging van doorsturen of sluiten om af te drukken (`POST /api/meldingen/:id/einde/brief`, R-091 en R-092). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = eindebriefSchema;

const vast = { zaaknummer: '2026-000002', aan: 'Kees de Hoop' };

export const sluitbrief: Eindebrief = {
  ...vast,
  doorsturing: null,
  sluiting: {
    dagtekening: '2026-12-28',
    betreft: 'melding',
    ontvangenOp: '2026-11-02',
    geslotenOp: '2026-12-28',
    reden: 'Het onderzoek naar uw situatie is klaar. U deed daarna binnen zes weken geen aanvraag.',
    gevolg: 'De gemeente doet niets meer met deze melding. U krijgt er geen besluit over.',
    daarna:
      'Wilt u toch ondersteuning? Dan kunt u nog steeds een aanvraag doen. U hoeft niet opnieuw te melden. Klopt dit niet? Neem dan contact op met de gemeente. Wij kunnen uw zaak weer openen.',
  },
};

export const doorstuurbrief: Eindebrief = {
  ...vast,
  doorsturing: {
    dagtekening: '2026-11-20',
    betreft: 'melding',
    ontvangenOp: '2026-11-02',
    soort: 'andere gemeente',
    naar: 'Gemeente Heuvelstad',
    doorgestuurdOp: '2026-11-19',
    reden: 'U woont sinds 1 november in Heuvelstad. Die gemeente gaat over uw ondersteuning.',
    gevolg:
      'Wij stuurden alleen uw melding door, niet de rest van uw gegevens. Onze gemeente behandelt uw melding niet verder. U krijgt er van ons geen besluit over.',
    daarna:
      'Klopt dit niet, of bent u het er niet mee eens? Neem dan contact op met onze gemeente. Wilt u toch ondersteuning van onze gemeente, dan kunt u een nieuwe melding doen.',
  },
  sluiting: null,
};
