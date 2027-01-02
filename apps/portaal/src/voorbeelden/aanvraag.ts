import { type EigenAanvraag, eigenAanvraagSchema } from '../bff';

// De aanvraag bij een eigen melding (`GET /api/portaal/meldingen/:id/aanvraag`, R-025, R-030).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = eigenAanvraagSchema;

const voorzieningen = [
  { id: 'begeleiding', naam: 'begeleiding' },
  { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
];

/** Nog geen aanvraag: de lijst om uit te kiezen; de inwoner stemde in met berichten via het portaal. */
export const nogGeenAanvraag: EigenAanvraag = {
  aanvraag: null,
  voorzieningen,
  instemmingPortaal: true,
  kanNogInstemmen: false,
  einde: null,
};

/** Nog geen aanvraag, en de inwoner stemde niet in met berichten via het portaal (besluit 9). */
export const nogGeenAanvraagZonderInstemming: EigenAanvraag = { ...nogGeenAanvraag, instemmingPortaal: false };

/** De aanvraag is gedaan; de gemeente heeft nog niet beslist. */
export const aanvraagGedaan: EigenAanvraag = {
  aanvraag: {
    id: 'A-1',
    aanvraagdatum: '2026-11-17',
    voorziening: { naam: 'hulp bij het huishouden' },
    beslistermijn: {
      einddatum: '2026-12-01',
      uitleg:
        'De gemeente beslist uiterlijk op 1 december 2026: twee weken na de aanvraag van 17 november 2026 (Wmo 2015, art. 2.3.5 lid 2).',
      staatStil: false,
    },
    besluit: null,
    intrekking: null,
  },
  voorzieningen,
  instemmingPortaal: true,
  kanNogInstemmen: false,
  einde: null,
};

/** Aangevraagd zonder in te stemmen met berichten via het portaal: dat kan nog tot het besluit is vastgesteld. */
export const aanvraagZonderInstemming: EigenAanvraag = {
  ...aanvraagGedaan,
  instemmingPortaal: false,
  kanNogInstemmen: true,
};

/** Het besluit is bekendgemaakt; de beschikking staat bij de berichten (R-030). */
export const aanvraagMetBesluit: EigenAanvraag = {
  ...aanvraagGedaan,
  aanvraag: aanvraagGedaan.aanvraag && {
    ...aanvraagGedaan.aanvraag,
    besluit: { dagtekening: '2026-11-24', bekendgemaaktOp: '2026-11-24', kanaal: 'portaal' },
  },
};

/** Zonder instemming met het portaal: het besluit ging per post, een dag na het vaststellen (R-030). */
export const aanvraagMetBesluitPerPost: EigenAanvraag = {
  ...aanvraagGedaan,
  aanvraag: aanvraagGedaan.aanvraag && {
    ...aanvraagGedaan.aanvraag,
    besluit: { dagtekening: '2026-11-24', bekendgemaaktOp: '2026-11-25', kanaal: 'post' },
  },
  instemmingPortaal: false,
};

/** De inwoner trok de aanvraag in; de bevestiging staat bij de berichten (R-048). */
export const aanvraagIngetrokken: EigenAanvraag = {
  ...aanvraagGedaan,
  aanvraag: aanvraagGedaan.aanvraag && {
    ...aanvraagGedaan.aanvraag,
    intrekking: { ingetrokkenOp: '2026-11-20', kanaal: 'portaal' },
  },
};

/** Ingetrokken zonder instemming met het portaal: de bevestiging komt per post (R-048). */
export const aanvraagIngetrokkenPerPost: EigenAanvraag = {
  ...aanvraagGedaan,
  aanvraag: aanvraagGedaan.aanvraag && {
    ...aanvraagGedaan.aanvraag,
    intrekking: { ingetrokkenOp: '2026-11-20', kanaal: 'post' },
  },
  instemmingPortaal: false,
};

/** De gemeente stuurde de aanvraag door (R-091 van wmo-aanvraag): er komt geen besluit, en de beslistermijn staat er niet meer. */
export const aanvraagDoorgestuurd: EigenAanvraag = {
  ...aanvraagGedaan,
  einde: { soort: 'doorgestuurd', op: '2026-11-19' },
};

/** De gemeente sloot de zaak terwijl er een aanvraag lag (R-092 van wmo-aanvraag). */
export const aanvraagInGeslotenZaak: EigenAanvraag = {
  ...aanvraagGedaan,
  einde: { soort: 'gesloten', op: '2026-11-23' },
};

/** De aanvraag bij een oude zaak: de uiterste beslisdatum is niet te bepalen (#505). */
export const oudeAanvraag: EigenAanvraag = {
  ...aanvraagGedaan,
  aanvraag: aanvraagGedaan.aanvraag && {
    ...aanvraagGedaan.aanvraag,
    id: 'A-0',
    aanvraagdatum: '2010-06-01',
    beslistermijn: {
      einddatum: null,
      uitleg: 'De uiterste datum voor het besluit is voor deze aanvraag niet te berekenen.',
      staatStil: false,
    },
  },
};

/** De gemeente vroeg om een aanvulling en wacht (R-090): er is nog geen uiterste beslisdatum. */
export const aanvraagWachtOpAanvulling: EigenAanvraag = {
  ...aanvraagGedaan,
  aanvraag: aanvraagGedaan.aanvraag && {
    ...aanvraagGedaan.aanvraag,
    beslistermijn: {
      einddatum: null,
      uitleg:
        'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 20 november 2026. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
      staatStil: true,
    },
  },
};
