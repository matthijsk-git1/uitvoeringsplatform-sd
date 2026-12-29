import { type Inrichting, inrichtingSchema } from '../bff/inrichting';

// Voorbeelden van de inrichting zoals de beheerder die ziet (`GET /api/beheer/inrichting`; R-050, AUD-014). Alleen synthetische namen en codes.

export const schema = inrichtingSchema;

/** Een gemeente met de Wmo en Jeugd, en drie teams van de Wmo: op aantal zaken, op wijk en niet automatisch. */
export const ingericht: Inrichting = {
  instelling: {
    toets: 'altijd',
    voorbereiderMagVaststellen: false,
    ondertekening: [
      {
        domein: 'wmo',
        functie: 'teammanager Wmo',
        mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
      },
      {
        domein: 'jeugd',
        functie: 'teammanager Jeugd',
        mandaatbesluit: 'Mandaatbesluit Jeugd Vlietdorp 2026 (synthetisch)',
      },
      {
        domein: 'inkomen',
        functie: 'teammanager Inkomen',
        mandaatbesluit: 'Mandaatbesluit Inkomen Vlietdorp 2027 (synthetisch)',
      },
    ],
    meldenNamensAnder: true,
    gemeentecode: '0518',
  },
  voorzieningen: [
    { domein: 'wmo', naam: 'begeleiding' },
    { domein: 'wmo', naam: 'hulp bij het huishouden' },
    { domein: 'jeugd', naam: 'ambulante jeugdhulp' },
  ],
  producten: [
    {
      domein: 'wmo',
      voorziening: 'begeleiding',
      aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
      categorie: '02',
      code: 'VB01',
      laatsteDag: null,
    },
    {
      domein: 'wmo',
      voorziening: 'hulp bij het huishouden',
      aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
      categorie: '01',
      code: 'VH01',
      laatsteDag: '2026-12-31',
    },
    {
      domein: 'jeugd',
      voorziening: 'ambulante jeugdhulp',
      aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
      categorie: '45',
      code: 'VJ45',
      laatsteDag: null,
    },
  ],
  aanbieders: [{ naam: 'Aanbieder Vlietdorp (synthetisch)', agbCode: '00000001', laatsteDag: null }],
  bewaartermijnen: [
    {
      domein: 'wmo',
      nummer: '8.1.1',
      omschrijving: 'Wmo-voorziening verstrekt',
      jaren: 15,
      weken: null,
      grondslag: 'Wmo 2015 art. 5.3.4',
    },
    {
      domein: 'jeugd',
      nummer: '8.1.2',
      omschrijving: 'Individuele jeugdhulpvoorziening verstrekt',
      jaren: 20,
      weken: null,
      grondslag: 'Selectielijst gemeenten 2020, 8.1.2',
    },
    {
      domein: 'inkomen',
      nummer: '8.1',
      omschrijving: 'Uitkering of inkomensvoorziening verstrekt',
      jaren: 10,
      weken: null,
      grondslag: 'Selectielijst gemeenten 2020, 8.1',
    },
    {
      domein: 'inkomen',
      nummer: '8.2',
      omschrijving: 'Uitkering of inkomensvoorziening geweigerd',
      jaren: 5,
      weken: null,
      grondslag: 'Selectielijst gemeenten 2020, 8.2',
    },
    {
      domein: 'inkomen',
      nummer: '8.4.1',
      omschrijving: 'Voorziening in het sociaal domein afgebroken',
      jaren: null,
      weken: 6,
      grondslag: 'Selectielijst gemeenten 2020, 8.4.1',
    },
  ],
  inkomensbedragen: [
    {
      naam: 'norm alleenstaande',
      niveau: 'landelijk',
      eenheid: 'centen',
      waarde: 144_805,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-06-30',
      bron: 'B-076',
    },
    {
      naam: 'vermogensgrens alleenstaande',
      niveau: 'landelijk',
      eenheid: 'centen',
      waarde: 826_500,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-06-30',
      bron: 'B-076',
    },
    {
      naam: 'drempelbedrag',
      niveau: 'landelijk',
      eenheid: 'centen',
      waarde: 18_100,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-06-30',
      bron: 'B-076',
    },
    {
      naam: 'vrijgesteld percentage',
      niveau: 'gemeente',
      eenheid: 'honderdste procent',
      waarde: 11_000,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-12-31',
      bron: 'Beleidsregels bijzondere bijstand Vlietdorp 2027 (synthetisch)',
    },
    {
      naam: 'draagkrachtpercentage',
      niveau: 'gemeente',
      eenheid: 'honderdste procent',
      waarde: 3_500,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-12-31',
      bron: 'Beleidsregels bijzondere bijstand Vlietdorp 2027 (synthetisch)',
    },
    {
      naam: 'draagkrachtperiode',
      niveau: 'gemeente',
      eenheid: 'maanden',
      waarde: 12,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-12-31',
      bron: 'Beleidsregels bijzondere bijstand Vlietdorp 2027 (synthetisch)',
    },
    {
      naam: 'drempelbedrag toepassen',
      niveau: 'gemeente',
      eenheid: 'ja of nee',
      waarde: 0,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-12-31',
      bron: 'Beleidsregels bijzondere bijstand Vlietdorp 2027 (synthetisch)',
    },
    {
      naam: 'aanvraagtermijn',
      niveau: 'gemeente',
      eenheid: 'maanden',
      waarde: 3,
      geldtVan: '2027-01-01',
      geldtTotEnMet: '2027-12-31',
      bron: 'Beleidsregels bijzondere bijstand Vlietdorp 2027 (synthetisch)',
    },
  ],
  verdeelregels: [
    { team: { id: 'anker', naam: 'Anker' }, soort: 'caseload', versie: 1, wijken: [] },
    {
      team: { id: 'noord', naam: 'Team Noord' },
      soort: 'wijk',
      versie: 2,
      wijken: [
        {
          wijkcode: 'W-NOORD',
          consulent: { id: '1a2b3c4d-0000-4000-8000-000000000002', naam: 'Fatima Synthetisch' },
        },
        { wijkcode: 'W-ZUID', consulent: { id: '1a2b3c4d-0000-4000-8000-000000000004', naam: null } },
      ],
    },
    { team: { id: 'oost', naam: 'Team Oost' }, soort: 'geen', versie: null, wijken: [] },
  ],
  signaalgrenzen: [
    { termijn: 'wmo-onderzoek', dagen: 21 },
    { termijn: 'wmo-beslissen', dagen: 5 },
    { termijn: 'jeugd-beslissen', dagen: 14 },
    { termijn: 'inkomen-beslissen', dagen: 14 },
  ],
  laatstGewijzigd: {
    toets: '2026-11-02T10:00:00Z',
    ondertekening: '2026-11-12T13:30:00Z',
    melden: null,
    voorzieningen: null,
    producten: '2026-11-10T08:15:00Z',
    aanbieders: null,
    bewaartermijnen: null,
    inkomensbedragen: '2026-12-20T09:00:00Z',
    verdeelregels: '2026-11-09T14:45:00Z',
    signaalgrenzen: '2026-11-10T08:30:00Z',
  },
};

/** Een gemeente die nog bijna niets instelde: geen mandaat voor Jeugd, geen producten en geen team dat automatisch verdeelt. */
export const deelsIngericht: Inrichting = {
  ...ingericht,
  instelling: {
    toets: 'nooit',
    voorbereiderMagVaststellen: true,
    ondertekening: [
      { domein: 'wmo', functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit Heuvelstad 2026 (synthetisch)' },
      { domein: 'jeugd', functie: null, mandaatbesluit: null },
      { domein: 'inkomen', functie: null, mandaatbesluit: null },
    ],
    meldenNamensAnder: false,
    gemeentecode: null,
  },
  producten: [],
  aanbieders: [],
  bewaartermijnen: [],
  inkomensbedragen: [],
  verdeelregels: [{ team: { id: 'west', naam: 'Team West' }, soort: 'geen', versie: null, wijken: [] }],
  signaalgrenzen: [
    { termijn: 'wmo-onderzoek', dagen: 14 },
    { termijn: 'wmo-beslissen', dagen: 5 },
  ],
  laatstGewijzigd: {
    toets: null,
    ondertekening: null,
    melden: null,
    voorzieningen: null,
    producten: null,
    aanbieders: null,
    bewaartermijnen: null,
    inkomensbedragen: null,
    verdeelregels: null,
    signaalgrenzen: null,
  },
};

/** Een nieuwe gemeente: ook geen instellingen. Alleen de voorziening van Jeugd staat vast in het platform. */
export const nogNiets: Inrichting = {
  ...deelsIngericht,
  instelling: null,
  voorzieningen: [{ domein: 'jeugd', naam: 'ambulante jeugdhulp' }],
};
