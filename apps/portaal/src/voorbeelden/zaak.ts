import { type EigenZaak, eigenZaakSchema } from '../bff';

// Eén eigen melding (`GET /api/portaal/meldingen/:id`): termijn, hulpvraag, aanvraag (R-016), verslag (R-014) en het
// persoonlijk plan (R-020).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenZaakSchema;

/** Met een verstrekt verslag: een aanvraag is nu mogelijk (R-016). */
export const zaak: EigenZaak = {
  id: 'M-1',
  meldingsdatum: '2026-10-20',
  status: 'in behandeling',
  onderzoekstermijn: {
    einddatum: '2026-12-01',
    uitleg:
      'Het onderzoek moet uiterlijk op 1 december 2026 klaar zijn: zes weken na de melding van 20 oktober 2026 (Wmo 2015, art. 2.3.2).',
  },
  hulpvraag: 'Synthetisch: hulp bij het huishouden',
  verslagVerstrekt: true,
  aanvragenMogelijk: { mogelijk: true, reden: 'onderzoek uitgevoerd' },
  persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
};

/** Nog zonder verslag: een aanvraag kan pas als het onderzoek klaar is. */
export const zaakZonderVerslag: EigenZaak = {
  ...zaak,
  verslagVerstrekt: false,
  aanvragenMogelijk: { mogelijk: false, reden: null },
};

/** De inwoner diende al een persoonlijk plan in, na de wettelijke plangelegenheid (R-020, R-VB3). */
export const zaakMetPlan: EigenZaak = {
  ...zaak,
  persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: ['2026-10-29T14:00:00.000Z'] },
};
