import type { z } from 'zod';
import { jeugdreactiebriefSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/reactieverzoek/brief` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is een
// voorbeeld.

export const schema = jeugdreactiebriefSchema;

export const jeugdreactiebrief: z.infer<typeof schema> = {
  zaaknummer: '2026-000041',
  aan: 'Olga Synthetisch',
  dagtekening: '2027-02-17',
  aanvraagdatum: '2027-02-08',
  voorziening: 'ambulante jeugdhulp',
  kind: 'Kai Synthetisch',
  aanleiding:
    'De gemeente heeft gegevens die anders zijn dan wat u zelf vertelde. Daardoor kan het zijn dat uw aanvraag wordt afgewezen. Voordat de gemeente beslist, mag u hierop reageren (Algemene wet bestuursrecht, art. 4:7).',
  afwijking: 'Synthetisch: u vertelde dat school niet helpt. School schrijft dat er elke dag een begeleider is.',
  uiterlijk: '2027-02-24',
  hoe: 'Dat kan tot en met 24 februari 2027: met een brief of e-mail, per telefoon of aan de balie. U kiest zelf hoe.',
  gevolg: 'Horen wij niets van u, dan beslissen wij met de gegevens die wij hebben.',
};
