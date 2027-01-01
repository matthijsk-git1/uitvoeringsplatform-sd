import { type Meldingsregel, werkvoorraadregelSchema } from '../bff/werkvoorraad';

// Voorbeelden van één regel van de werkvoorraad, zoals de BFF ze geeft (in `GET /api/werkvoorraad`). Alleen
// synthetisch, met vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden;
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = werkvoorraadregelSchema;

/** Nieuw, de termijn op "let op" op 16 november 2026: zes weken na de melding van 12 oktober 2026 (R-001, R-002). */
export const nieuweRegel: Meldingsregel = {
  id: 'M-3',
  zaaknummer: '2026-000003',
  meldingsdatum: '2026-10-12',
  status: 'nieuw',
  termijn: 'onderzoekstermijn',
  einddatum: '2026-11-23',
  termijnstatus: 'let op',
  resterendeDagen: 7,
  uitleg:
    'Het onderzoek moet uiterlijk op 23 november 2026 klaar zijn: zes weken na de melding van 12 oktober 2026 (Wmo 2015, art. 2.3.2).',
};

/** Opgepakt, met een ruime termijn op 16 november 2026. */
export const regelInBehandeling: Meldingsregel = {
  id: 'M-1',
  zaaknummer: '2026-000001',
  meldingsdatum: '2026-11-02',
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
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
export const regelZonderEinddatum: Meldingsregel = {
  id: 'M-9',
  zaaknummer: '2026-000009',
  meldingsdatum: '2027-12-06',
  status: 'nieuw',
  termijn: 'onderzoekstermijn',
  einddatum: null,
  termijnstatus: null,
  resterendeDagen: null,
  uitleg: 'De einddatum is nog niet te bepalen: de feestdagentabel dekt 2028 niet volledig.',
};

/** Nieuw, de termijn eindigt op 16 november 2026: zes weken na de melding van 5 oktober 2026 (R-001, R-002). */
export const regelVandaag: Meldingsregel = {
  id: 'M-4',
  zaaknummer: '2026-000004',
  meldingsdatum: '2026-10-05',
  status: 'nieuw',
  termijn: 'onderzoekstermijn',
  einddatum: '2026-11-16',
  termijnstatus: 'vandaag',
  resterendeDagen: 0,
  uitleg:
    'Het onderzoek moet uiterlijk op 16 november 2026 klaar zijn: zes weken na de melding van 5 oktober 2026 (Wmo 2015, art. 2.3.2).',
};

/** Opgepakt, de termijn op 16 november 2026 een week verstreken: zes weken na 28 september 2026 (R-001, R-002). */
export const regelVerstreken: Meldingsregel = {
  id: 'M-2',
  zaaknummer: '2026-000002',
  meldingsdatum: '2026-09-28',
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
  einddatum: '2026-11-09',
  termijnstatus: 'verstreken',
  resterendeDagen: -7,
  uitleg:
    'Het onderzoek moet uiterlijk op 9 november 2026 klaar zijn: zes weken na de melding van 28 september 2026 (Wmo 2015, art. 2.3.2).',
};

/**
 * Het verslag is op 9 november 2026 verstrekt, op de laatste dag van de termijn (zoals GC-063): de termijnstatus is
 * `onderzoek uitgevoerd`, zonder resterende dagen (R-002, R-013; besluit 9).
 */
export const regelOnderzoekUitgevoerd: Meldingsregel = {
  id: 'M-8',
  zaaknummer: '2026-000008',
  meldingsdatum: '2026-09-28',
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
  einddatum: '2026-11-09',
  termijnstatus: 'onderzoek uitgevoerd',
  resterendeDagen: null,
  uitleg:
    'Het onderzoek moet uiterlijk op 9 november 2026 klaar zijn: zes weken na de melding van 28 september 2026 (Wmo 2015, art. 2.3.2).',
};

/**
 * Met een aanvraag van 17 november 2026 loopt de beslistermijn (R-027): twee weken na de aanvraag (R-026). Op
 * 23 november 2026 nog acht dagen.
 */
export const regelMetBeslistermijn: Meldingsregel = {
  id: 'M-6',
  zaaknummer: '2026-000006',
  meldingsdatum: '2026-10-20',
  status: 'in behandeling',
  termijn: 'beslistermijn',
  einddatum: '2026-12-01',
  termijnstatus: 'ruim',
  resterendeDagen: 8,
  uitleg:
    'De gemeente beslist uiterlijk op 1 december 2026: twee weken na de aanvraag van 17 november 2026 (Wmo 2015, art. 2.3.5 lid 2).',
};

/** De gemeente vroeg op 19 november 2026 om een aanvulling (R-090): de beslistermijn staat stil en er is nog geen einddatum. */
export const regelStaatStil: Meldingsregel = {
  ...regelMetBeslistermijn,
  einddatum: null,
  termijnstatus: 'staat stil',
  resterendeDagen: null,
  uitleg:
    'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 20 november 2026. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
};
