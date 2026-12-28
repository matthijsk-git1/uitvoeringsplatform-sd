import { type UitgezonderdDossier, uitgezonderdeDossiersSchema } from '../bff/bijstandsvernietiging';

// Voorbeelden van de uitgezonderde dossiers bijzondere bijstand (`GET /api/inkomen/vernietigingslijst/uitgezonderd`, R-073 van inkomen, V-I35). Alleen synthetisch,
// met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = uitgezonderdeDossiersSchema;

/** Een dossier dat bijna weer op de lijst komt, en een dossier waarvan de medewerker geen naam meer heeft. */
export const uitgezonderdeDossiers: readonly UitgezonderdDossier[] = [
  {
    id: 'IA-5',
    zaaknummer: '2027-000005',
    geslotenOp: '2027-02-15',
    uitgezonderdTotEnMet: '2037-06-30',
    reden: 'Er loopt nog een klacht over de behandeling. Die is naar verwachting in juni klaar.',
    door: 'Imke Synthetisch',
    vastgelegdOp: '2037-03-23',
    uitzondering: 12,
  },
  {
    id: 'IA-2',
    zaaknummer: '2027-000002',
    geslotenOp: '2027-01-20',
    uitgezonderdTotEnMet: '2038-01-31',
    reden: 'Nodig voor een onderzoek van de rekenkamer.',
    door: null,
    vastgelegdOp: '2037-02-02',
    uitzondering: 9,
  },
];

export const nietsUitgezonderd: readonly UitgezonderdDossier[] = [];
