import type { Melding } from '../bff/melding';

// Voorbeelden van één melding, zoals de BFF ze geeft (`GET /api/meldingen/:id`, en als regel in de
// werkvoorraad). Alleen synthetisch, met vaste datums; de peildatum is 16 november 2026. De componenttests
// en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door het schema.

/** Nieuw, de termijn op "let op": zes weken na de melding van 12 oktober 2026 (R-001, R-002). */
export const nieuweMelding: Melding = {
  id: 'M-3',
  meldingsdatum: '2026-10-12',
  status: 'nieuw',
  einddatum: '2026-11-23',
  termijnstatus: 'let op',
  resterendeDagen: 7,
  uitleg:
    'Het onderzoek moet uiterlijk op 23 november 2026 klaar zijn: zes weken na de melding van 12 oktober 2026 (Wmo 2015, art. 2.3.2).',
};

/** Opgepakt, met een ruime termijn. */
export const meldingInBehandeling: Melding = {
  id: 'M-1',
  meldingsdatum: '2026-11-02',
  status: 'in behandeling',
  einddatum: '2026-12-14',
  termijnstatus: 'ruim',
  resterendeDagen: 28,
  uitleg:
    'Het onderzoek moet uiterlijk op 14 december 2026 klaar zijn: zes weken na de melding van 2 november 2026 (Wmo 2015, art. 2.3.2).',
};

/** De einddatum is niet te bepalen: geen termijnstatus, wel de uitleg waarom. */
export const meldingZonderEinddatum: Melding = {
  id: 'M-9',
  meldingsdatum: '2026-10-12',
  status: 'nieuw',
  einddatum: null,
  termijnstatus: null,
  resterendeDagen: null,
  uitleg: 'De einddatum is nog niet te bepalen: de feestdagentabel dekt 2028 niet volledig.',
};
