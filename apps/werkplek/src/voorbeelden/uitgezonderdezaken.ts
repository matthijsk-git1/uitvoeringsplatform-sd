import { type UitgezonderdeZaken, uitgezonderdeZakenSchema } from '../bff/vernietigingslijst';

// Voorbeelden van de uitgezonderde zaken (`GET /api/vernietigingslijst/uitgezonderd`, R-035, GC-267). Alleen synthetisch, met vaste datums. Elke andere export dan
// `schema` is een voorbeeld.

export const schema = uitgezonderdeZakenSchema;

/** Een zaak die bijna weer op de lijst komt, en een zaak waarvan de medewerker geen naam meer heeft. */
export const tweeUitgezonderd: UitgezonderdeZaken = {
  peildatum: '2042-03-02',
  zaken: [
    {
      zaak: 'M-5',
      zaaknummer: '2026-000005',
      laatsteWijziging: '2026-12-21',
      uitgezonderdTotEnMet: '2042-06-30',
      reden: 'Er loopt nog een klacht over de behandeling. Die is naar verwachting in juni klaar.',
      door: 'Tara Synthetisch',
      vastgelegdOp: '2042-01-06',
      uitzondering: 12,
    },
    {
      zaak: 'M-2',
      zaaknummer: '2026-000002',
      laatsteWijziging: '2026-12-15',
      uitgezonderdTotEnMet: '2043-01-31',
      reden: 'Nodig voor een onderzoek van de rekenkamer.',
      door: null,
      vastgelegdOp: '2041-12-17',
      uitzondering: 9,
    },
  ],
};

/** Na het uitzonderen van M-4 (`naUitzonderen` in vernietigingslijst.ts). */
export const naUitzonderenVanM4: UitgezonderdeZaken = {
  peildatum: '2042-03-02',
  zaken: [
    {
      zaak: 'M-4',
      zaaknummer: '2026-000004',
      laatsteWijziging: '2026-12-18',
      uitgezonderdTotEnMet: '2043-06-30',
      reden: 'Er loopt nog een bezwaar over deze zaak.',
      door: 'Tara Synthetisch',
      vastgelegdOp: '2042-03-02',
      uitzondering: 13,
    },
  ],
};

export const geenUitgezonderd: UitgezonderdeZaken = { peildatum: '2042-03-02', zaken: [] };
