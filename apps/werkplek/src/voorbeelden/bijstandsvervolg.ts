import { type Bijstandsvervolg, bijstandsvervolgSchema } from '../bff/bijstandsvervolg';
import { bijstandszaakBesloten } from './bijstandszaak';
import { kopBekendgemaakt } from './bijstandszaakkop';

// Voorbeelden van wat er na een toekenning bekend werd (`GET /api/inkomen/aanvragen/:id/vervolg`, R-070 van inkomen; Nora uit V-I8). Alleen synthetisch,
// met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandsvervolgSchema;

const wijziging = { ...kopBekendgemaakt, vervolgNodig: true };

export const nogNietsVeranderd: Bijstandsvervolg = {
  zaakkop: kopBekendgemaakt,
  aanvraag: bijstandszaakBesloten.id,
  zaaknummer: bijstandszaakBesloten.zaaknummer,
  gezien: 4,
  vervolg: {
    toegekend: 42_400,
    eigenBijdrageToen: 42_400,
    eigenBijdrageNu: 42_400,
    bijstandNu: 42_400,
    verschil: 0,
    teruggekregen: 0,
    eerderBesloten: 0,
    hoogstens: 0,
    draagkrachtVrij: 0,
  },
  feiten: [],
  taken: [],
};

/** Na een afwijzing volgt er niets. */
export const geenToekenning: Bijstandsvervolg = { ...nogNietsVeranderd, vervolg: null };

const vastgelegd = {
  bekendOp: '2027-05-10',
  vervangt: null,
  herkomst: 'medewerker',
  vastgelegdOp: '2027-05-10T10:00:00.000Z',
  gecorrigeerd: false,
  afgehandeld: null,
} as const;

/** De Raad verlaagde de eigen bijdrage; of de inwoner geld terugkreeg, is nog niet bekend. */
export const teruggaveNagaan: Bijstandsvervolg = {
  ...nogNietsVeranderd,
  zaakkop: wijziging,
  gezien: 5,
  vervolg: {
    toegekend: 42_400,
    eigenBijdrageToen: 42_400,
    eigenBijdrageNu: 19_600,
    bijstandNu: 19_600,
    verschil: 22_800,
    teruggekregen: 0,
    eerderBesloten: 0,
    hoogstens: 0,
    draagkrachtVrij: 0,
  },
  feiten: [
    {
      ...vastgelegd,
      soort: 'eigen bijdrage',
      volgnummer: 5,
      geldtVanaf: '2027-04-19',
      bedrag: 19_600,
      raadsbesluit: {
        datum: '2027-04-19',
        kenmerk: '2 AB 1234',
        soort: 'gewone toevoeging',
        verlaging: true,
        ontvangenDoorAdvocaat: null,
      },
    },
  ],
  taken: [{ soort: 'teruggave nagaan', feit: 5 }],
};

/** V-I26: de inwoner betaalde de eigen bijdrage nooit; de consulent schreef dat op. */
export const afgehandeld: Bijstandsvervolg = {
  ...teruggaveNagaan,
  zaakkop: kopBekendgemaakt,
  feiten: teruggaveNagaan.feiten.map((feit) => ({
    ...feit,
    afgehandeld: {
      toelichting: 'Synthetisch: de inwoner betaalde de eigen bijdrage nooit.',
      tijdstip: '2027-05-12T09:00:00.000Z',
    },
  })),
  taken: [],
};

/** V-I8: de Raad betaalde € 228,00 terug. */
export const terugvorderen: Bijstandsvervolg = {
  ...teruggaveNagaan,
  gezien: 6,
  vervolg: {
    toegekend: 42_400,
    eigenBijdrageToen: 42_400,
    eigenBijdrageNu: 19_600,
    bijstandNu: 19_600,
    verschil: 22_800,
    teruggekregen: 22_800,
    eerderBesloten: 0,
    hoogstens: 22_800,
    draagkrachtVrij: 0,
  },
  feiten: [
    ...teruggaveNagaan.feiten,
    {
      ...vastgelegd,
      soort: 'teruggave',
      volgnummer: 6,
      geldtVanaf: '2027-05-03',
      bedrag: 22_800,
      betaaldDoor: 'Raad',
      stuk: 'brief van de Raad van 28 april',
      raadsbesluit: null,
    },
  ],
  taken: [{ soort: 'terugvordering beoordelen', feit: 6 }],
};

/** Daarna trok de Raad de toevoeging in; afhandelen kan pas na het besluit over terugvorderen. */
export const ingetrokken: Bijstandsvervolg = {
  ...terugvorderen,
  gezien: 7,
  feiten: [
    ...terugvorderen.feiten,
    {
      ...vastgelegd,
      soort: 'toevoeging ingetrokken',
      volgnummer: 7,
      geldtVanaf: '2027-05-20',
      bekendOp: '2027-05-24',
      reden: 'onjuiste gegevens',
      raadsbesluit: null,
    },
  ],
  taken: [...terugvorderen.taken, { soort: 'toevoeging ingetrokken', feit: 7 }],
};

/** Het besluit over terugvorderen is vastgesteld en moet nog op de post. */
export const nogTeVersturen: Bijstandsvervolg = {
  ...terugvorderen,
  vervolg: {
    toegekend: 42_400,
    eigenBijdrageToen: 42_400,
    eigenBijdrageNu: 19_600,
    bijstandNu: 19_600,
    verschil: 22_800,
    teruggekregen: 22_800,
    eerderBesloten: 22_800,
    hoogstens: 0,
    draagkrachtVrij: 0,
  },
  taken: [],
};
