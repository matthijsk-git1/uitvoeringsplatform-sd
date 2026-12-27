import { type GeslotenDossier, geslotenDossierSchema } from '../bff/bijstandsdossier';

// Een gesloten dossier, gevonden op zaaknummer (`GET /api/inkomen/gesloten-dossiers/:zaaknummer`, R-071 van inkomen): geen inwoner of bedrag. Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = geslotenDossierSchema;

export const geslotenBijIvo: GeslotenDossier = {
  id: 'IA-1',
  zaaknummer: '2027-000007',
  geslotenOp: '2027-04-22T09:30:00.000Z',
  team: 'inkomen',
  consulent: 'I-1',
};

/** Nadat de teamleider het aan Ilona gaf. */
export const geslotenBijIlona: GeslotenDossier = { ...geslotenBijIvo, consulent: 'I-2' };
