import { type Jeugdeindebrief, jeugdeindebriefSchema } from '../bff/jeugdzaakeinde';

// De bevestiging van doorsturen of sluiten bij Jeugd om af te drukken (`POST /api/jeugd/aanvragen/:id/einde/brief`, R-095 en R-096). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdeindebriefSchema;

const vast = { zaaknummer: '2026-000041', aan: 'Olga Synthetisch' };
const over = { aanvraagdatum: '2027-02-08', voorziening: 'ambulante jeugdhulp', kind: 'Kai Synthetisch' };

/** De ouder vroeg de andere zaak ook zelf aan: dan staat het nummer erin. */
export const jeugdsluitbrief: Jeugdeindebrief = {
  ...vast,
  doorsturing: null,
  sluiting: {
    ...over,
    dagtekening: '2027-02-17',
    geslotenOp: '2027-02-17',
    reden: 'U vroeg deze jeugdhulp ook aan in de zaak met zaaknummer 2026-000038. Met die aanvraag gaan wij verder.',
    gevolg: 'De gemeente doet niets meer met deze aanvraag. U krijgt er geen besluit over.',
    daarna: 'Klopt dit niet? Neem dan contact op met de gemeente. Wij kunnen uw zaak weer openen.',
  },
};

export const jeugddoorstuurbrief: Jeugdeindebrief = {
  ...vast,
  doorsturing: {
    ...over,
    dagtekening: '2027-02-11',
    soort: 'andere gemeente',
    naar: 'Gemeente Heuvelstad',
    doorgestuurdOp: '2027-02-10',
    reden: 'Uw kind woont sinds 1 februari in Heuvelstad. Die gemeente gaat over de jeugdhulp.',
    gevolg:
      'Wij stuurden alleen uw aanvraag door, niet de rest van de gegevens. Onze gemeente behandelt uw aanvraag niet verder. U krijgt er van ons geen besluit over.',
    daarna:
      'Klopt dit niet, of bent u het er niet mee eens? Neem dan contact op met onze gemeente. Wilt u toch jeugdhulp van onze gemeente, dan kunt u opnieuw een aanvraag doen.',
  },
  sluiting: null,
};
