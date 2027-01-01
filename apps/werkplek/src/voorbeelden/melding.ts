import { type Melding, meldingSchema } from '../bff/melding';
import { nieuweRegel, regelInBehandeling, regelMetBeslistermijn, regelZonderEinddatum } from './werkvoorraadregel';
import { kees } from './client';

// Voorbeelden van één melding, de zaak (W2), zoals de BFF ze geeft (`GET /api/meldingen/:id`): de regel uit de
// werkvoorraad met de hulpvraag, het onderzoek (R-013) en de taken. Alleen synthetisch, met vaste datums. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = meldingSchema;

const nogNietUitgevoerd = { uitgevoerdOp: null, dag: null, binnenTermijn: null };

/** Nieuw, met een hulpvraag; het onderzoek is nog niet uitgevoerd en er zijn geen taken. */
export const nieuweMelding: Melding = {
  cliënt: kees,
  bewaring: null,
  einde: null,
  verslagVerouderd: false,
  ...nieuweRegel,
  verslagmomenten: [],
  documentmomenten: [],
  aanvraagdatum: null,
  eindeOnderzoekstermijn: nieuweRegel.einddatum,
  hulpvraag: 'Synthetisch: ik kan mijn huis niet meer zelf schoonhouden sinds mijn heupoperatie.',
  onderzoek: nogNietUitgevoerd,
  vorigeConsulent: null,
  taken: [],
};

/**
 * In behandeling: de consulent (C-15, zie `medewerker.ts`) kreeg de melding na een overdracht (open taak). Het verslag
 * is op 12 november 2026 verstrekt, binnen de termijn tot 14 december. Daarna vroeg de inwoner twee keer een
 * correctie: de eerste handelde een collega (C-22) nog af, de tweede staat open. De taken in de volgorde van de API.
 */
export const meldingInBehandeling: Melding = {
  cliënt: kees,
  bewaring: null,
  einde: null,
  verslagVerouderd: false,
  ...regelInBehandeling,
  termijnstatus: 'onderzoek uitgevoerd',
  resterendeDagen: null,
  verslagmomenten: [
    { dag: '2026-11-13', soort: 'correctieverzoek' },
    { dag: '2026-11-13', soort: 'reactie' },
    { dag: '2026-11-14', soort: 'afhandeling' },
    { dag: '2026-11-15', soort: 'correctieverzoek' },
    { dag: '2026-11-15', soort: 'reactie' },
  ],
  documentmomenten: [
    { dag: '2026-11-05', soort: 'toegevoegd' },
    { dag: '2026-11-05', soort: 'toegevoegd' },
    { dag: '2026-11-12', soort: 'toegevoegd' },
    { dag: '2026-11-16', soort: 'vrijgegeven' },
  ],
  aanvraagdatum: null,
  eindeOnderzoekstermijn: regelInBehandeling.einddatum,
  hulpvraag:
    'Synthetisch: ik wil weer zelf boodschappen kunnen doen.\nDe trap naar de voordeur lukt niet meer zonder hulp.',
  onderzoek: { uitgevoerdOp: '2026-11-12T10:15:00.000Z', dag: '2026-11-12', binnenTermijn: 'ja' },
  vorigeConsulent: { naam: 'Daan Vermeer' },
  taken: [
    { id: 'taak-OV-1', soort: 'overdracht', correctieverzoek: null, status: 'open', eigenaar: 'C-15' },
    { id: 'taak-CV-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', status: 'afgehandeld', eigenaar: 'C-22' },
    { id: 'taak-CV-2', soort: 'correctieverzoek', correctieverzoek: 'CV-2', status: 'open', eigenaar: 'C-15' },
  ],
};

/** In behandeling, zonder hulpvraag, zonder onderzoek en zonder taken. */
export const meldingZonderHulpvraag: Melding = {
  bewaring: null,
  einde: null,
  verslagVerouderd: false,
  ...regelInBehandeling,
  verslagmomenten: [],
  documentmomenten: [],
  aanvraagdatum: null,
  eindeOnderzoekstermijn: regelInBehandeling.einddatum,
  id: 'M-5',
  zaaknummer: '2026-000005',
  cliënt: kees,
  hulpvraag: null,
  onderzoek: nogNietUitgevoerd,
  vorigeConsulent: null,
  taken: [],
};

/**
 * De termijn is verstreken: zes weken na de melding van 28 september 2026 is 9 november 2026 (R-001). Het verslag
 * is op 12 november verstrekt, dus na het einde van de termijn; peildatum 16 november 2026.
 */
export const meldingNaDeTermijn: Melding = {
  bewaring: null,
  einde: null,
  verslagVerouderd: false,
  id: 'M-7',
  zaaknummer: '2026-000007',
  cliënt: kees,
  meldingsdatum: '2026-09-28',
  status: 'in behandeling',
  termijn: 'onderzoekstermijn',
  einddatum: '2026-11-09',
  termijnstatus: 'onderzoek uitgevoerd',
  resterendeDagen: null,
  uitleg:
    'Het onderzoek moet uiterlijk op 9 november 2026 klaar zijn: zes weken na de melding van 28 september 2026 (Wmo 2015, art. 2.3.2).',
  verslagmomenten: [],
  documentmomenten: [],
  aanvraagdatum: null,
  eindeOnderzoekstermijn: '2026-11-09',
  hulpvraag: 'Synthetisch: ik heb hulp nodig bij het aankleden.',
  onderzoek: { uitgevoerdOp: '2026-11-12T08:30:00.000Z', dag: '2026-11-12', binnenTermijn: 'nee' },
  vorigeConsulent: null,
  taken: [],
};

/** Dezelfde peildatum en einddatum, maar zonder verstrekking loopt de teller door (R-002). */
export const onderzoekNogOpen: Melding = {
  ...meldingNaDeTermijn,
  termijnstatus: 'verstreken',
  resterendeDagen: -7,
  onderzoek: nogNietUitgevoerd,
};

/** Zonder einddatum: het onderzoek is uitgevoerd, maar of dat binnen de termijn was, is niet te bepalen. */
export const meldingZonderEinddatum: Melding = {
  cliënt: kees,
  bewaring: null,
  einde: null,
  verslagVerouderd: false,
  ...regelZonderEinddatum,
  termijnstatus: 'onderzoek uitgevoerd',
  verslagmomenten: [],
  documentmomenten: [],
  aanvraagdatum: null,
  eindeOnderzoekstermijn: null,
  status: 'in behandeling',
  hulpvraag: 'Synthetisch: ik zoek dagbesteding.',
  onderzoek: { uitgevoerdOp: '2027-12-20T09:00:00.000Z', dag: '2027-12-20', binnenTermijn: null },
  vorigeConsulent: null,
  taken: [],
};

/**
 * Met een aanvraag: de beslistermijn loopt (R-027). Het onderzoek is uitgevoerd op 12 november 2026, binnen de
 * onderzoekstermijn tot 1 december; de aanvraag is van 17 november.
 */
export const meldingMetAanvraag: Melding = {
  cliënt: kees,
  bewaring: null,
  einde: null,
  verslagVerouderd: false,
  ...regelMetBeslistermijn,
  hulpvraag: 'Synthetisch: hulp bij het huishouden',
  verslagmomenten: [],
  documentmomenten: [],
  aanvraagdatum: '2026-11-17',
  eindeOnderzoekstermijn: '2026-12-01',
  onderzoek: { uitgevoerdOp: '2026-11-12T10:15:00.000Z', dag: '2026-11-12', binnenTermijn: 'ja' },
  vorigeConsulent: null,
  taken: [],
};

/**
 * Afgerond met een bekendgemaakte toekenning op 15 februari 2027 (GC-172): de zaak heeft de categorie 8.1.1 en mag op
 * zijn vroegst vijftien jaar na de laatste wijziging worden vernietigd (R-034 van archief).
 */
export const afgerondeMeldingMetBewaring: Melding = {
  id: 'M-10',
  zaaknummer: '2026-000010',
  cliënt: kees,
  meldingsdatum: '2027-01-11',
  status: 'afgerond',
  termijn: 'beslistermijn',
  einddatum: '2027-02-22',
  termijnstatus: 'ruim',
  resterendeDagen: 7,
  uitleg:
    'De gemeente beslist uiterlijk op 22 februari 2027: twee weken na de aanvraag van 8 februari 2027 (Wmo 2015, art. 2.3.5 lid 2).',
  hulpvraag: 'Synthetisch: hulp bij het huishouden',
  verslagmomenten: [],
  documentmomenten: [],
  aanvraagdatum: '2027-02-08',
  eindeOnderzoekstermijn: '2027-02-22',
  onderzoek: { uitgevoerdOp: '2027-02-01T09:00:00.000Z', dag: '2027-02-01', binnenTermijn: 'ja' },
  vorigeConsulent: null,
  taken: [],
  bewaring: {
    categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
    grondslag: 'Wmo 2015 art. 5.3.4',
    laatsteWijziging: '2027-02-15',
    vroegsteDagVanVernietigen: '2042-02-15',
  },
  einde: null,
  verslagVerouderd: false,
};

/** Gesloten zonder besluit (R-092 van wmo-aanvraag): er loopt geen termijn, en de consulent kan haar weer openen. */
export const geslotenMelding: Melding = {
  ...meldingInBehandeling,
  status: 'gesloten',
  termijnstatus: null,
  taken: [],
  uitleg: 'De zaak is gesloten: er loopt geen termijn.',
  einde: { soort: 'gesloten', op: '2026-12-28' },
};

/** Doorgestuurd naar een andere gemeente (R-091 van wmo-aanvraag). */
export const doorgestuurdeMelding: Melding = {
  ...geslotenMelding,
  status: 'afgerond',
  uitleg: 'De melding is afgerond: er loopt geen termijn.',
  einde: { soort: 'doorgestuurd', op: '2026-11-20' },
};

/** De aanvraag kwam meer dan een half jaar na het verslag (R-092 van wmo-aanvraag). */
export const meldingMetOudVerslag: Melding = { ...meldingMetAanvraag, verslagVerouderd: true };
