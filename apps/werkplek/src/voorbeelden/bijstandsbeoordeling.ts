import { type Bijstandsbeoordeling, bijstandsbeoordelingSchema } from '../bff/bijstandsbeoordeling';
import { kopBekendgemaakt, kopBuitenDeRoute, kopInBehandeling } from './bijstandszaakkop';

// Voorbeelden van de beoordeling van een aanvraag voor bijzondere bijstand (`GET /api/inkomen/aanvragen/:id/beoordeling`, R-063 tot en met R-065 van inkomen;
// Nora uit V-I1 en V-I3). Alleen synthetisch, met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandsbeoordelingSchema;

const OPEN = { antwoord: null, toelichting: '' };
const opgegeven = {
  bekendOp: '2027-02-08',
  vervangt: null,
  herkomst: 'inwoner',
  vastgelegdOp: '2027-02-08T09:15:00.000Z',
  telt: true,
} as const;

/** Nog niets beoordeeld, en het besluit van de Raad is nog niet overgenomen. */
export const legeBeoordeling: Bijstandsbeoordeling = {
  aanvraag: 'IA-1',
  zaaknummer: '2027-000007',
  versie: 0,
  opgeslagenOp: null,
  antwoorden: { kosten: OPEN, noodzaak: OPEN, omstandigheden: OPEN, uitzondering: OPEN },
  uitkomst: { uitkomst: 'onvolledig', ontbreekt: ['kosten'] },
  buitenDeRoute: [],
  feiten: [
    { ...opgegeven, volgnummer: 1, soort: 'leefvorm', leefvorm: 'alleen', geldtVanaf: '2027-02-08' },
    { ...opgegeven, volgnummer: 2, soort: 'inkomen', bedrag: 180_000, geldtVanaf: '2027-01-01' },
    {
      ...opgegeven,
      volgnummer: 3,
      soort: 'vermogen',
      getoondeGrens: 826_500,
      bedrag: null,
      geldtVanaf: '2027-02-08',
    },
  ],
  nogOnbekend: [],
  raadsbesluit: null,
  opTijd: null,
  melding: null,
  vermogensgrens: 826_500,
  zaakkop: kopInBehandeling,
};

/** Na een aanvraag op papier die alleen het inkomen noemt (V-I39). */
export const beoordelingNaPapier: Bijstandsbeoordeling = {
  ...legeBeoordeling,
  feiten: [
    { ...opgegeven, volgnummer: 1, soort: 'inkomen', bedrag: 180_000, geldtVanaf: '2027-01-01', herkomst: 'op papier' },
  ],
  nogOnbekend: [
    { soort: 'leefvorm', geldtVanaf: '2027-02-08' },
    { soort: 'vermogen', geldtVanaf: '2027-02-08' },
  ],
};

/** Met een partner bij de aanvraag die nog niet antwoordde (V-I40). */
export const beoordelingMetPartner: Bijstandsbeoordeling = {
  ...legeBeoordeling,
  feiten: [
    { ...opgegeven, volgnummer: 1, soort: 'leefvorm', leefvorm: 'met partner', geldtVanaf: '2027-02-08' },
    { ...opgegeven, volgnummer: 2, soort: 'inkomen', bedrag: 250_000, geldtVanaf: '2027-01-01' },
    {
      ...opgegeven,
      volgnummer: 3,
      soort: 'vermogen',
      getoondeGrens: 1_653_000,
      bedrag: null,
      geldtVanaf: '2027-02-08',
    },
  ],
  nogOnbekend: [{ soort: 'toestemming partner', geldtVanaf: '2027-02-08' }],
  vermogensgrens: 1_653_000,
};

/** De partner stemde zelf in via het portaal. */
export const beoordelingPartnerStemdeIn: Bijstandsbeoordeling = {
  ...beoordelingMetPartner,
  feiten: [
    ...beoordelingMetPartner.feiten,
    {
      ...opgegeven,
      volgnummer: 4,
      soort: 'toestemming partner',
      toestemming: 'ja',
      geldtVanaf: '2027-02-10',
      bekendOp: '2027-02-10',
      herkomst: 'partner',
      vastgelegdOp: '2027-02-10T18:40:00.000Z',
    },
  ],
  nogOnbekend: [],
};

/** Het besluit van de Raad is overgenomen, op tijd en zonder signalen (V-I3). */
export const beoordelingMetRaadsbesluit: Bijstandsbeoordeling = {
  ...legeBeoordeling,
  feiten: [
    ...legeBeoordeling.feiten,
    {
      ...opgegeven,
      volgnummer: 4,
      soort: 'eigen bijdrage',
      bedrag: 42_400,
      geldtVanaf: '2027-02-04',
      bekendOp: '2027-02-10',
      herkomst: 'medewerker',
      vastgelegdOp: '2027-02-11T10:00:00.000Z',
    },
  ],
  raadsbesluit: {
    datum: '2027-02-02',
    kenmerk: 'SYN-0001',
    soort: 'gewone toevoeging',
    verlaging: true,
    ontvangenDoorAdvocaat: '2027-02-04',
    volgnummer: 4,
    eigenBijdrage: 42_400,
    signalen: [],
    nieuwBesluitTotEnMet: '2027-03-16',
  },
  opTijd: { uitkomst: 'op tijd', uiterlijk: '2027-05-04' },
};

const ja = (toelichting = '') => ({ antwoord: 'ja' as const, toelichting });

/** Elke vraag is ja: er is te rekenen. */
export const beoordelingKlaar: Bijstandsbeoordeling = {
  ...beoordelingMetRaadsbesluit,
  versie: 2,
  opgeslagenOp: '2027-02-16T14:05:00.000Z',
  antwoorden: { kosten: ja(), noodzaak: ja('Er is een toevoeging.'), omstandigheden: ja(), uitzondering: OPEN },
  uitkomst: { uitkomst: 'rekenen' },
};

/** Een nee bij de tweede vraag: een voorstel om af te wijzen. */
export const beoordelingAfwijzen: Bijstandsbeoordeling = {
  ...beoordelingKlaar,
  versie: 3,
  antwoorden: {
    ...beoordelingKlaar.antwoorden,
    noodzaak: { antwoord: 'nee', toelichting: 'De Raad trok de toevoeging in (synthetisch).' },
    omstandigheden: OPEN,
  },
  uitkomst: { uitkomst: 'afwijzen', wegens: 'noodzaak' },
};

/** V-I13: te laat aangevraagd, met twee signalen bij het besluit; de vraag over een uitzondering komt erbij. */
export const beoordelingTeLaat: Bijstandsbeoordeling = {
  ...beoordelingKlaar,
  raadsbesluit: {
    datum: '2026-10-05',
    kenmerk: 'SYN-0002',
    soort: 'gewone toevoeging',
    verlaging: false,
    ontvangenDoorAdvocaat: null,
    volgnummer: 4,
    eigenBijdrage: 42_400,
    signalen: ['verlaging ontbreekt', 'bedragen van dat jaar niet bekend'],
    nieuwBesluitTotEnMet: '2026-11-16',
  },
  opTijd: { uitkomst: 'te laat', uiterlijk: '2027-01-05' },
  uitkomst: { uitkomst: 'onvolledig', ontbreekt: ['uitzondering'] },
};

/** V-I24: de inwoner meldde zich eerder, en was daarmee op tijd. */
export const beoordelingMetMelding: Bijstandsbeoordeling = {
  ...beoordelingTeLaat,
  opTijd: { uitkomst: 'op tijd', uiterlijk: '2027-01-05' },
  melding: { gemeldOp: '2026-12-28', reden: 'Telefoonnotitie van 28 december (synthetisch).' },
  uitkomst: { uitkomst: 'rekenen' },
};

/** De consulent verbeterde het inkomen naar het gemiddelde van drie maanden. */
export const beoordelingMetGemiddelde: Bijstandsbeoordeling = {
  ...beoordelingKlaar,
  feiten: [
    ...beoordelingKlaar.feiten.map((f) => (f.soort === 'inkomen' ? { ...f, telt: false } : f)),
    {
      ...opgegeven,
      volgnummer: 5,
      soort: 'inkomen',
      bedrag: 165_000,
      overDrieMaanden: true,
      geldtVanaf: '2026-11-01',
      bekendOp: '2027-02-15',
      vervangt: 2,
      herkomst: 'medewerker',
      vastgelegdOp: '2027-02-16T09:00:00.000Z',
    },
  ],
};

/** De inwoner bleek met een partner te wonen: buiten de route, dus geen vragen meer. */
export const beoordelingBuitenDeRoute: Bijstandsbeoordeling = {
  ...beoordelingMetRaadsbesluit,
  buitenDeRoute: ['niet alleenstaand'],
  uitkomst: null,
  zaakkop: kopBuitenDeRoute,
  feiten: [
    ...beoordelingMetRaadsbesluit.feiten.map((f) => (f.soort === 'leefvorm' ? { ...f, telt: false } : f)),
    {
      ...opgegeven,
      volgnummer: 5,
      soort: 'leefvorm',
      leefvorm: 'met partner',
      geldtVanaf: '2027-02-08',
      bekendOp: '2027-02-15',
      vervangt: 1,
      herkomst: 'medewerker',
      vastgelegdOp: '2027-02-16T09:00:00.000Z',
    },
  ],
};

/** Het besluit is vastgesteld: er verandert niets meer. */
export const beoordelingVastgesteld: Bijstandsbeoordeling = { ...beoordelingKlaar, zaakkop: kopBekendgemaakt };
