import { type Reactiebrief, reactiebriefSchema } from '../bff/besluit';

// De brief met de vraag om een reactie (`POST /api/meldingen/:id/beschikking/reactieverzoek/brief`, R-089). Alleen synthetisch. Elke andere
// export dan `schema` is een voorbeeld.

export const schema = reactiebriefSchema;

export const reactiebrief: Reactiebrief = {
  zaaknummer: '2026-000006',
  aan: 'Kees de Hoop',
  dagtekening: '2026-11-19',
  aanvraagdatum: '2026-11-17',
  voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
  aanleiding:
    'De gemeente heeft gegevens die anders zijn dan wat u zelf vertelde. Daardoor kan het zijn dat uw aanvraag wordt afgewezen. Voordat de gemeente beslist, mag u hierop reageren (Algemene wet bestuursrecht, art. 4:7).',
  afwijking:
    'Synthetisch: u vertelde dat u alleen woont. In het register staat dat uw dochter op hetzelfde adres woont.',
  uiterlijk: '2026-11-26',
  hoe: 'Dat kan tot en met 26 november 2026: met een brief of e-mail, per telefoon of aan de balie. U kiest zelf hoe.',
  gevolg: 'Horen wij niets van u, dan beslissen wij met de gegevens die wij hebben.',
};
