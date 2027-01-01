import { type EigenZaak, eigenZaakSchema } from '../bff';

// Eén eigen melding (`GET /api/portaal/meldingen/:id`): termijn, hulpvraag, aanvraag (R-016), verslag (R-014) en het
// persoonlijk plan (R-020).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenZaakSchema;

/** Met een verstrekt verslag: een aanvraag is nu mogelijk (R-016). */
export const zaak: EigenZaak = {
  id: 'M-1',
  zaaknummer: '2026-000001',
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
  bewaartermijn: null,
  einde: null,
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

/**
 * Afgehandeld met een besluit (GC-179): de gemeente bewaart de gegevens vijftien jaar na de laatste wijziging. Het
 * portaal toont het criterium, geen datum (R-034 van archief, ST8).
 */
export const afgerondeZaak: EigenZaak = {
  ...zaak,
  status: 'afgerond',
  bewaartermijn: { jaren: 15, grondslag: 'Wmo 2015 art. 5.3.4' },
};

/** Gesloten omdat er na het onderzoek geen aanvraag kwam (R-092 van wmo-aanvraag): een aanvraag kan nog. */
export const geslotenZaak: EigenZaak = {
  ...zaak,
  status: 'gesloten',
  einde: { soort: 'gesloten', op: '2027-01-11' },
};

/** Doorgestuurd naar een andere gemeente (R-091 van wmo-aanvraag): hier kan niets meer. */
export const doorgestuurdeZaak: EigenZaak = {
  ...zaakZonderVerslag,
  status: 'afgerond',
  einde: { soort: 'doorgestuurd', op: '2026-11-19' },
};

/** Een oude zaak buiten de feestdagentabel (#505): de uiterste datum en de plangelegenheid zijn niet te bepalen. */
export const oudeZaak: EigenZaak = {
  ...zaak,
  id: 'M-0',
  zaaknummer: '2010-000009',
  meldingsdatum: '2010-05-03',
  onderzoekstermijn: {
    einddatum: null,
    uitleg: 'De uiterste datum van het onderzoek is voor deze melding niet te berekenen.',
  },
  persoonlijkPlan: { totEnMet: null, ontvangen: [] },
};
