import { type MijnTaken, mijnTakenSchema } from '../bff/taken';

// Voorbeelden van Mijn taken, zoals de BFF ze geeft (`GET /api/taken`). Alleen synthetisch, met vaste tijdstippen. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.

export const schema = mijnTakenSchema;

/** Elke soort één keer, de oudste eerst, zoals de API ze geeft. */
export const takenVanElkeSoort: MijnTaken = {
  taken: [
    {
      id: 'T-1',
      soort: 'overdracht',
      melding: 'M-1',
      zaaknummer: '2026-000001',
      correctieverzoek: null,
      vorigeConsulent: { naam: 'Daan Vermeer' },
      sinds: '2026-11-12T09:15:00.000Z',
    },
    {
      id: 'T-2',
      soort: 'mogelijke dubbele persoon',
      melding: 'M-3',
      zaaknummer: '2026-000003',
      correctieverzoek: null,
      vorigeConsulent: null,
      sinds: '2026-11-13T14:30:00.000Z',
    },
    {
      id: 'T-3',
      soort: 'correctieverzoek',
      melding: 'M-1',
      zaaknummer: '2026-000001',
      correctieverzoek: 'CV-1',
      vorigeConsulent: null,
      sinds: '2026-11-16T08:05:00.000Z',
    },
  ],
};

/** Twee taken `retourbericht` (R-032): de aanbieder keurde af, en de aanbieder reageerde niet. */
export const takenMetRetourbericht: MijnTaken = {
  taken: [
    {
      id: 'T-4',
      soort: 'retourbericht',
      melding: 'M-1',
      zaaknummer: '2026-000001',
      correctieverzoek: null,
      retourbericht: { aanleiding: 'afgekeurd', retourcodes: ['0001'] },
      vorigeConsulent: null,
      sinds: '2026-11-25T09:00:00.000Z',
    },
    {
      id: 'T-5',
      soort: 'retourbericht',
      melding: 'M-3',
      zaaknummer: '2026-000003',
      correctieverzoek: null,
      retourbericht: { aanleiding: 'uitgebleven', retourcodes: [] },
      vorigeConsulent: null,
      sinds: '2026-11-27T08:00:00.000Z',
    },
  ],
};

/** Een taak `retourbericht` met de aanleiding `niet verzonden` (R-032): het versturen mislukt steeds. */
export const takenNietVerzonden: MijnTaken = {
  taken: [
    {
      id: 'T-6',
      soort: 'retourbericht',
      melding: 'M-4',
      zaaknummer: '2026-000004',
      correctieverzoek: null,
      retourbericht: { aanleiding: 'niet verzonden', retourcodes: [] },
      vorigeConsulent: null,
      sinds: '2026-11-27T08:00:00.000Z',
    },
  ],
};

/** Geen open taken. */
export const geenTaken: MijnTaken = { taken: [] };
