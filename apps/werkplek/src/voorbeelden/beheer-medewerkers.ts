import { type BeheerMedewerkers, beheerMedewerkersSchema } from '../bff/beheer';

// Voorbeelden van de medewerkers zoals de beheerder ze ziet (`GET /api/beheer/medewerkers`; R-023, ADR-0035), met
// dezelfde ID's als `./beheer.ts`. Daan is nog geen lid van een team en logde nog nooit in. Alleen synthetische namen.

export const schema = beheerMedewerkersSchema;

export const beheerMedewerkers: BeheerMedewerkers = {
  medewerkers: [
    { id: '1a2b3c4d-0000-4000-8000-000000000003', naam: 'Daan Synthetisch', ingelogd: false },
    { id: '1a2b3c4d-0000-4000-8000-000000000002', naam: 'Fatima Synthetisch', ingelogd: true },
    { id: '1a2b3c4d-0000-4000-8000-000000000001', naam: 'Tara Synthetisch', ingelogd: true },
  ],
};

/** Nog geen medewerkers met een naam. */
export const geenMedewerkers: BeheerMedewerkers = { medewerkers: [] };
