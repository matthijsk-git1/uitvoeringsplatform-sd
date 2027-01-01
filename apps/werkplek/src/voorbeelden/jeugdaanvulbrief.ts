import { type Jeugdaanvulbrief, jeugdaanvulbriefSchema } from '../bff/jeugdbesluit';

// Het antwoord op `POST /api/jeugd/aanvragen/:id/besluit/aanvulverzoek/brief` (R-094 van jeugd). Alleen synthetisch. Elke andere export dan `schema` is
// een voorbeeld.

export const schema = jeugdaanvulbriefSchema;

export const jeugdaanvulbrief: Jeugdaanvulbrief = {
  zaaknummer: '2026-000041',
  aan: 'Olga Synthetisch',
  dagtekening: '2027-02-17',
  aanvraagdatum: '2027-02-08',
  voorziening: 'ambulante jeugdhulp',
  kind: 'Kai Synthetisch',
  aanleiding: 'De gemeente kan nog niet op uw aanvraag beslissen. Wij missen dit van u:',
  stukken: ['Synthetisch: het laatste verslag van school', 'Synthetisch: welke medicijnen Kai gebruikt'],
  uiterlijk: '2027-02-24',
  hoe: 'U kunt het geven tot en met 24 februari 2027: met een brief of e-mail, per telefoon of aan de balie.',
  termijn:
    'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).',
  gevolg:
    'Krijgen wij het niet op tijd, dan kan de gemeente besluiten uw aanvraag niet te behandelen (Algemene wet bestuursrecht, art. 4:5).',
};
