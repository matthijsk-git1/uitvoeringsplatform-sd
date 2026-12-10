import { type Melding, meldingSchema } from '../bff/melding';
import { nieuweRegel, regelInBehandeling, regelMetBeslistermijn, regelZonderEinddatum } from './werkvoorraadregel';

// Voorbeelden van één melding, de zaak (W2), zoals de BFF ze geeft (`GET /api/meldingen/:id`): de regel uit de
// werkvoorraad met de hulpvraag, het onderzoek (R-013) en de taken. Alleen synthetisch, met vaste datums. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = meldingSchema;

const nogNietUitgevoerd = { uitgevoerdOp: null, dag: null, binnenTermijn: null };

/** Nieuw, met een hulpvraag; het onderzoek is nog niet uitgevoerd en er zijn geen taken. */
export const nieuweMelding: Melding = {
  ...nieuweRegel,
  eindeOnderzoekstermijn: nieuweRegel.einddatum,
  hulpvraag: 'Synthetisch: ik kan mijn huis niet meer zelf schoonhouden sinds mijn heupoperatie.',
  onderzoek: nogNietUitgevoerd,
  taken: [],
};

/**
 * In behandeling: de consulent (C-15, zie `medewerker.ts`) kreeg de melding na een overdracht (open taak). Het verslag
 * is op 12 november 2026 verstrekt, binnen de termijn tot 14 december. Daarna vroeg de inwoner twee keer een
 * correctie: de eerste handelde een collega (C-22) nog af, de tweede staat open. De taken in de volgorde van de API.
 */
export const meldingInBehandeling: Melding = {
  ...regelInBehandeling,
  eindeOnderzoekstermijn: regelInBehandeling.einddatum,
  hulpvraag:
    'Synthetisch: ik wil weer zelf boodschappen kunnen doen.\nDe trap naar de voordeur lukt niet meer zonder hulp.',
  onderzoek: { uitgevoerdOp: '2026-11-12T10:15:00.000Z', dag: '2026-11-12', binnenTermijn: 'ja' },
  taken: [
    { id: 'taak-OV-1', soort: 'overdracht', correctieverzoek: null, status: 'open', eigenaar: 'C-15' },
    { id: 'taak-CV-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', status: 'afgehandeld', eigenaar: 'C-22' },
    { id: 'taak-CV-2', soort: 'correctieverzoek', correctieverzoek: 'CV-2', status: 'open', eigenaar: 'C-15' },
  ],
};

/** In behandeling, zonder hulpvraag, zonder onderzoek en zonder taken. */
export const meldingZonderHulpvraag: Melding = {
  ...regelInBehandeling,
  eindeOnderzoekstermijn: regelInBehandeling.einddatum,
  id: 'M-5',
  hulpvraag: null,
  onderzoek: nogNietUitgevoerd,
  taken: [],
};

/**
 * De termijn is verstreken: zes weken na de melding van 28 september 2026 is 9 november 2026 (R-001). Het verslag
 * is op 12 november verstrekt, dus na het einde van de termijn; peildatum 16 november 2026.
 */
export const meldingNaDeTermijn: Melding = {
  id: 'M-7',
  meldingsdatum: '2026-09-28',
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
  einddatum: '2026-11-09',
  termijnstatus: 'verstreken',
  resterendeDagen: -7,
  uitleg:
    'Het onderzoek moet uiterlijk op 9 november 2026 klaar zijn: zes weken na de melding van 28 september 2026 (Wmo 2015, art. 2.3.2).',
  eindeOnderzoekstermijn: '2026-11-09',
  hulpvraag: 'Synthetisch: ik heb hulp nodig bij het aankleden.',
  onderzoek: { uitgevoerdOp: '2026-11-12T08:30:00.000Z', dag: '2026-11-12', binnenTermijn: 'nee' },
  taken: [],
};

/** Zonder einddatum: het onderzoek is uitgevoerd, maar of dat binnen de termijn was, is niet te bepalen. */
export const meldingZonderEinddatum: Melding = {
  ...regelZonderEinddatum,
  eindeOnderzoekstermijn: null,
  status: 'in behandeling',
  hulpvraag: 'Synthetisch: ik zoek dagbesteding.',
  onderzoek: { uitgevoerdOp: '2027-12-20T09:00:00.000Z', dag: '2027-12-20', binnenTermijn: null },
  taken: [],
};

/**
 * Met een aanvraag: de beslistermijn loopt (R-027). Het onderzoek is uitgevoerd op 12 november 2026, binnen de
 * onderzoekstermijn tot 1 december; de aanvraag is van 17 november.
 */
export const meldingMetAanvraag: Melding = {
  ...regelMetBeslistermijn,
  hulpvraag: 'Synthetisch: hulp bij het huishouden',
  eindeOnderzoekstermijn: '2026-12-01',
  onderzoek: { uitgevoerdOp: '2026-11-12T10:15:00.000Z', dag: '2026-11-12', binnenTermijn: 'ja' },
  taken: [],
};
