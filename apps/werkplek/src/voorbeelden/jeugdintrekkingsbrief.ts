import { type Jeugdintrekkingsbrief, jeugdintrekkingsbriefSchema } from '../bff/jeugdhandeling';
import { jeugdzaak } from './jeugdzaak';

// De bevestiging van een intrekking om af te drukken (`POST /api/jeugd/aanvragen/:id/intrekking/brief`, R-049 van jeugd). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdintrekkingsbriefSchema;

export const jeugdintrekkingsbrief: Jeugdintrekkingsbrief = {
  zaaknummer: jeugdzaak.zaaknummer,
  aan: jeugdzaak.aanvrager.naam,
  dagtekening: '2027-03-15',
  aanvraagdatum: jeugdzaak.datumVanOntvangst,
  voorziening: jeugdzaak.voorziening,
  kind: jeugdzaak.kind.naam,
  ingetrokkenOp: '2027-03-12',
  weg: 'telefoon',
  gevolg: 'De gemeente stopt met het behandelen van uw aanvraag. U krijgt er geen besluit over.',
  daarna:
    'Klopt dit niet? Neem dan contact op met de gemeente. Wilt u later toch jeugdhulp, dan kunt u opnieuw een aanvraag doen.',
};
