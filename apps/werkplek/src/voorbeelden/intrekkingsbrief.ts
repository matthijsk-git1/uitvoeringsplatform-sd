import { type Intrekkingsbrief, intrekkingsbriefSchema } from '../bff/besluit';
import { ingetrokkenPerPost } from './beschikking';

// De bevestiging van een intrekking om af te drukken (`POST /api/meldingen/:id/aanvraag/intrekking/brief`, R-048). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = intrekkingsbriefSchema;

const { aanvraag } = ingetrokkenPerPost;

export const intrekkingsbrief: Intrekkingsbrief = {
  melding: aanvraag.melding,
  aan: 'Marieke Synthetisch',
  dagtekening: '2026-11-23',
  aanvraagdatum: aanvraag.aanvraagdatum,
  voorziening: aanvraag.voorziening,
  ingetrokkenOp: '2026-11-20',
  weg: 'telefoon',
  gevolg: 'De gemeente stopt met het behandelen van uw aanvraag. U krijgt er geen besluit over.',
  daarna:
    'Klopt dit niet? Neem dan contact op met de gemeente. Wilt u later toch ondersteuning, dan kunt u een nieuwe melding doen.',
};
