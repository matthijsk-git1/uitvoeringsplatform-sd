import { type Aanvulbrief, aanvulbriefSchema } from '../bff/besluit';

// De brief met de vraag om een aanvulling (`POST /api/meldingen/:id/beschikking/aanvulverzoek/brief`, R-090). Alleen synthetisch. Elke andere
// export dan `schema` is een voorbeeld.

export const schema = aanvulbriefSchema;

export const aanvulbrief: Aanvulbrief = {
  zaaknummer: '2026-000006',
  aan: 'Kees de Hoop',
  dagtekening: '2026-11-19',
  aanvraagdatum: '2026-11-17',
  voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
  aanleiding: 'De gemeente kan nog niet op uw aanvraag beslissen. Wij missen dit van u:',
  stukken: ['Synthetisch: een offerte voor de traplift', 'Synthetisch: toestemming van uw verhuurder'],
  uiterlijk: '2026-11-26',
  hoe: 'U kunt het geven tot en met 26 november 2026: met een brief of e-mail, per telefoon of aan de balie.',
  termijn:
    'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).',
  gevolg:
    'Krijgen wij het niet op tijd, dan kan de gemeente besluiten uw aanvraag niet te behandelen (Algemene wet bestuursrecht, art. 4:5).',
};
