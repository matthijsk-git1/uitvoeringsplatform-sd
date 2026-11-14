import { type Werkvoorraadregel, werkvoorraadregelSchema } from '../bff/werkvoorraad';

// Voorbeelden van één regel van de werkvoorraad, zoals de BFF ze geeft (in `GET /api/werkvoorraad`). Alleen
// synthetisch, met vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden;
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = werkvoorraadregelSchema;

/** Nieuw, de termijn op "let op" op 16 november 2026: zes weken na de melding van 12 oktober 2026 (R-001, R-002). */
export const nieuweRegel: Werkvoorraadregel = {
  id: 'M-3',
  meldingsdatum: '2026-10-12',
  status: 'nieuw',
  einddatum: '2026-11-23',
  termijnstatus: 'let op',
  resterendeDagen: 7,
  uitleg:
    'Het onderzoek moet uiterlijk op 23 november 2026 klaar zijn: zes weken na de melding van 12 oktober 2026 (Wmo 2015, art. 2.3.2).',
};

/** Opgepakt, met een ruime termijn op 16 november 2026. */
export const regelInBehandeling: Werkvoorraadregel = {
  id: 'M-1',
  meldingsdatum: '2026-11-02',
  status: 'in behandeling',
  einddatum: '2026-12-14',
  termijnstatus: 'ruim',
  resterendeDagen: 28,
  uitleg:
    'Het onderzoek moet uiterlijk op 14 december 2026 klaar zijn: zes weken na de melding van 2 november 2026 (Wmo 2015, art. 2.3.2).',
};

/**
 * De einddatum is niet te bepalen: zes weken na 6 december 2027 valt in 2028, en de feestdagentabel van de API
 * dekt alleen 2026 en 2027. Geen termijnstatus; de uitleg zoals de API hem dan geeft.
 */
export const regelZonderEinddatum: Werkvoorraadregel = {
  id: 'M-9',
  meldingsdatum: '2027-12-06',
  status: 'nieuw',
  einddatum: null,
  termijnstatus: null,
  resterendeDagen: null,
  uitleg: 'De einddatum is nog niet te bepalen: de feestdagentabel dekt 2028 niet volledig.',
};
