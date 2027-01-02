import { type Bijstandszaak, bijstandszaakSchema } from '../bff/inkomen';
import { aanvullingPerPost, aanvullingWacht } from './bijstandsaanvulling';

// Voorbeelden van één aanvraag voor bijzondere bijstand (`GET /api/inkomen/aanvragen/:id`, R-072 van inkomen; Nora uit V-I1). Alleen synthetisch,
// met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandszaakSchema;

/** Toegewezen, nog niet opgepakt; het besluit van de Raad is er nog niet. */
export const bijstandszaak: Bijstandszaak = {
  id: 'IA-1',
  zaaknummer: '2027-000007',
  datumVanOntvangst: '2027-02-08',
  beslissing: {
    einddatum: '2027-04-05',
    uitleg:
      'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    staatStil: false,
  },
  termijn: { status: 'let op', resterendeDagen: 14 },
  stand: 'toegewezen',
  buitenDeRoute: [],
  besluit: 'geen concept',
  rekeningnummerNodig: false,
  vervolgNodig: false,
  sluitenNodig: false,
  wachtOp: 'consulent',
  inwoner: { naam: 'Nora Synthetisch', leeftijd: 34 },
  antwoorden: {
    leefvorm: 'alleen',
    inkomensmaand: '2027-01-01',
    maandinkomen: 144_805,
    getoondeGrens: 826_500,
    vermogen: null,
  },
  weg: 'portaal',
  kantoor: null,
  ontbrekendeOpgaven: [],
  instemmingPortaal: true,
  documenten: [],
  aanvulling: null,
  geslotenOp: null,
};

/** In behandeling, met het besluit van de Raad. */
export const bijstandszaakInBehandeling: Bijstandszaak = {
  ...bijstandszaak,
  stand: 'in behandeling',
  documenten: [
    {
      id: 'ID-1',
      soort: 'besluit van de Raad',
      mediatype: 'application/pdf',
      grootte: 245_760,
      toegevoegdOp: '2027-02-10T09:30:00.000Z',
    },
  ],
};

/** Woont met een partner, met vermogen boven de grens, zonder berichten via het portaal (V-I16). */
export const bijstandszaakBuitenDeRoute: Bijstandszaak = {
  ...bijstandszaak,
  buitenDeRoute: ['niet alleenstaand', 'leeftijd niet te bepalen'],
  inwoner: { naam: 'Nora Synthetisch', leeftijd: null },
  antwoorden: { ...bijstandszaak.antwoorden, leefvorm: 'met partner', vermogen: 900_000 },
  instemmingPortaal: false,
};

/** Op papier, gestuurd door het kantoor van de advocaat; de brief zegt alleen het inkomen (V-I39). */
export const bijstandszaakOpPapier: Bijstandszaak = {
  ...bijstandszaak,
  stand: 'in behandeling',
  weg: 'post',
  kantoor: { naam: 'Advocatenkantoor Voorbeeld', wilBetaling: false },
  antwoorden: {
    leefvorm: null,
    inkomensmaand: '2027-01-01',
    maandinkomen: 144_805,
    getoondeGrens: null,
    vermogen: null,
  },
  ontbrekendeOpgaven: ['opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer'],
  instemmingPortaal: false,
  documenten: [
    {
      id: 'ID-2',
      soort: 'aanvraag op papier',
      mediatype: 'application/pdf',
      grootte: 512_000,
      toegevoegdOp: '2027-02-10T09:30:00.000Z',
    },
  ],
};

const stilstaand = {
  einddatum: '2027-04-05',
  uitleg:
    'De gemeente wacht op stukken. Daarom staat de termijn om te beslissen stil vanaf 16 februari 2027. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
  staatStil: true,
};

/** Om stukken gevraagd via het portaal; de termijn staat stil. */
export const bijstandszaakWachtOpStukken: Bijstandszaak = {
  ...bijstandszaak,
  stand: 'in behandeling',
  beslissing: stilstaand,
  termijn: null,
  wachtOp: 'inwoner',
  aanvulling: aanvullingWacht,
};

/** Om stukken gevraagd per post: de brief is af te drukken. */
export const bijstandszaakStukkenPerPost: Bijstandszaak = {
  ...bijstandszaakWachtOpStukken,
  instemmingPortaal: false,
  aanvulling: aanvullingPerPost,
};

/** Het besluit is vastgesteld; de consulent stuurt de brief nog per post. */
export const bijstandszaakNogTeVersturen: Bijstandszaak = {
  ...bijstandszaakInBehandeling,
  instemmingPortaal: false,
  besluit: 'vastgesteld, nog te versturen',
};

/** Het besluit is bekendgemaakt: er loopt geen beslistermijn meer. */
export const bijstandszaakBesloten: Bijstandszaak = {
  ...bijstandszaakInBehandeling,
  besluit: 'bekendgemaakt',
  termijn: null,
  wachtOp: 'uitkeringsadministrateur',
};
