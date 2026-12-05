import { type MijnTaken, mijnTakenSchema } from '../bff/taken';

// Voorbeelden van Mijn taken, zoals de BFF ze geeft (`GET /api/taken`). Alleen synthetisch, met vaste tijdstippen. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.

export const schema = mijnTakenSchema;

/** Elke soort één keer, de oudste eerst, zoals de API ze geeft. */
export const takenVanElkeSoort: MijnTaken = {
  taken: [
    { id: 'T-1', soort: 'overdracht', melding: 'M-1', correctieverzoek: null, sinds: '2026-11-12T09:15:00.000Z' },
    {
      id: 'T-2',
      soort: 'mogelijke dubbele persoon',
      melding: 'M-3',
      correctieverzoek: null,
      sinds: '2026-11-13T14:30:00.000Z',
    },
    {
      id: 'T-3',
      soort: 'correctieverzoek',
      melding: 'M-1',
      correctieverzoek: 'CV-1',
      sinds: '2026-11-16T08:05:00.000Z',
    },
  ],
};

/** Geen open taken. */
export const geenTaken: MijnTaken = { taken: [] };
