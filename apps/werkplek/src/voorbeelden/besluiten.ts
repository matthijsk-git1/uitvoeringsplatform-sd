import { type Besluiten, besluitenSchema } from '../bff/besluit';

// Voorbeelden van de lijst Besluiten, zoals de BFF ze geeft (`GET /api/besluiten`, PL6): vaste velden zonder inhoud.
// Alleen synthetisch. `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = besluitenSchema;

/** Voor wie toetser en besluitvormer is: één zaak wacht op de toets, één op vaststellen; de vroegste datum eerst. */
export const besluiten: Besluiten = {
  besluiten: [
    {
      aanvraag: 'A-4',
      melding: 'M-4',
      zaaknummer: '2026-000004',
      voorziening: 'begeleiding',
      uitersteDatum: '2026-11-27',
      stand: 'wacht op vaststellen',
    },
    {
      aanvraag: 'A-6',
      melding: 'M-6',
      zaaknummer: '2026-000006',
      voorziening: 'hulp bij het huishouden',
      uitersteDatum: '2026-12-01',
      stand: 'wacht op toets',
    },
  ],
};

/** Met een aanvraag waarvan de uiterste beslisdatum niet te bepalen is (#505); de API zet haar onderaan. */
export const metOnbekendeDatum: Besluiten = {
  besluiten: [
    ...besluiten.besluiten,
    {
      aanvraag: 'A-0',
      melding: 'M-0',
      zaaknummer: '2026-000000',
      voorziening: 'begeleiding',
      uitersteDatum: null,
      stand: 'wacht op vaststellen',
    },
  ],
};

export const geenBesluiten: Besluiten = { besluiten: [] };
