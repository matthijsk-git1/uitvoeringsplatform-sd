import { type MijnJeugdteams, mijnJeugdteamsSchema } from '../bff/jeugd';
import { jeugdteams } from './jeugdteams';

// De eigen Jeugdteams met hun consulenten, zonder de aanvragen (`GET /api/jeugd/mijn-teams`, R-041 van jeugd). De teams van
// `./jeugdteams.ts`. Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = mijnJeugdteamsSchema;

export const mijnJeugdteams: MijnJeugdteams = jeugdteams.map(({ id, naam, consulenten }) => ({
  id,
  naam,
  consulenten,
}));
