import {
  beoordelingAfwijzen,
  beoordelingBuitenDeRoute,
  beoordelingKlaar,
  beoordelingMetGemiddelde,
  beoordelingMetMelding,
  beoordelingMetPartner,
  beoordelingMetRaadsbesluit,
  beoordelingNaPapier,
  beoordelingPartnerStemdeIn,
  beoordelingTeLaat,
  beoordelingVastgesteld,
  legeBeoordeling,
} from '../../../apps/werkplek/src/voorbeelden/bijstandsbeoordeling.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// De beoordeling van een aanvraag voor bijzondere bijstand (R-060 en R-063 tot en met R-065 van inkomen): het besluit van de Raad, de vragen in hun
// vaste volgorde, de gegevens van de inwoner en of het op tijd was. De voorbeelden zijn die van de componenttests
// (`apps/werkplek/src/Bijstandbeoordeling.test.tsx`).

const API = `/api/inkomen/aanvragen/${legeBeoordeling.aanvraag}`;
const LEZEN = `GET ${API}/beoordeling`;
const OPSLAAN = `PUT ${API}/beoordeling`;
const ADRES = `/bijstand/aanvragen/${legeBeoordeling.aanvraag}/beoordeling`;

export const scherm: Scherm = {
  titel: 'Bijzondere bijstand beoordelen',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Nog niets beoordeeld: eerst het besluit van de Raad, en één vraag zonder antwoord',
      adres: ADRES,
      bff: { [LEZEN]: ok(legeBeoordeling) },
      klaar: (pagina) => pagina.getByText('Nog niet opgeslagen.'),
    },
    {
      naam: 'besluit-overnemen',
      beschrijving: 'Het formulier voor het besluit van de Raad, zonder invoer verstuurd: bij elk veld wat er mist',
      adres: ADRES,
      bff: { [LEZEN]: ok(legeBeoordeling) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Besluit overnemen' }).click();
        await pagina.getByRole('button', { name: 'Overnemen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByText('Kies de soort toevoeging.'),
    },
    {
      naam: 'met-raadsbesluit',
      beschrijving: 'Het besluit van de Raad is overgenomen, en er was op tijd aangevraagd',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetRaadsbesluit) },
      klaar: (pagina) => pagina.getByText('SYN-0001'),
    },
    {
      naam: 'na-papier',
      beschrijving: 'Na een aanvraag op papier die alleen het inkomen noemt: wat nog onbekend is, en vastleggen',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingNaPapier) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Leefvorm vastleggen' }),
    },
    {
      naam: 'antwoord-van-de-partner',
      beschrijving: 'De partner antwoordde nog niet: de consulent legt vast wat op papier kwam (R-098)',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetPartner) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Antwoord van de partner vastleggen' }).click();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByRole('group', { name: 'Wat schreef de partner?' }),
    },
    {
      naam: 'partner-stemde-in',
      beschrijving: 'De partner is het eens met de aanvraag, en antwoordde zelf',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingPartnerStemdeIn) },
      klaar: (pagina) => pagina.getByText(/^Door de partner zelf geantwoord/),
    },
    {
      naam: 'klaar',
      beschrijving: 'Elke vraag is ja: door naar de berekening',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingKlaar) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar de berekening' }),
    },
    {
      naam: 'vastgesteld',
      beschrijving: 'Het besluit is vastgesteld: de antwoorden zijn alleen nog te lezen',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingVastgesteld) },
      klaar: (pagina) => pagina.getByText('Het besluit is vastgesteld.'),
    },
    {
      naam: 'afwijzen',
      beschrijving: 'Een nee bij de tweede vraag: een voorstel om af te wijzen, en de vraag erna staat er niet',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingAfwijzen) },
      klaar: (pagina) => pagina.getByText(/voorstel om af te wijzen/),
    },
    {
      naam: 'nee-zonder-toelichting',
      beschrijving: 'Een nee zonder toelichting: de fout staat bij die vraag, en er is niets opgeslagen',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetRaadsbesluit) },
      async handeling(pagina) {
        await pagina.getByRole('radio', { name: 'Nee' }).check();
        await pagina.getByRole('button', { name: 'Beoordeling opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('Schrijf in de toelichting waarom.'),
    },
    {
      naam: 'ander-scherm',
      beschrijving: 'Een ander scherm sloeg intussen iets op: niets overschreven, en de invoer blijft staan',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(beoordelingMetRaadsbesluit),
        [OPSLAAN]: { status: 409, lichaam: { message: 'Geweigerd', statusCode: 409, reden: 'beoordeling veranderd' } },
      },
      async handeling(pagina) {
        await pagina.getByRole('radio', { name: 'Ja' }).check();
        await pagina.getByRole('button', { name: 'Beoordeling opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/in een ander scherm opgeslagen/),
    },
    {
      naam: 'te-laat',
      beschrijving: 'Te laat aangevraagd: een vraag erbij over een uitzondering, en twee signalen bij het besluit',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingTeLaat) },
      klaar: (pagina) => pagina.getByRole('group', { name: /toch een uitzondering/ }),
    },
    {
      naam: 'eerder-gemeld',
      beschrijving: 'De inwoner meldde zich vóór de aanvraag, en was daarmee op tijd',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetMelding) },
      klaar: (pagina) => pagina.getByText('Eerder gemeld op'),
    },
    {
      naam: 'inkomen-verbeteren',
      beschrijving: 'Het inkomen verbeteren: één maand of het gemiddelde van drie',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingKlaar) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Inkomen verbeteren' }).click();
        await pagina.getByRole('radio', { name: /^Het gemiddelde van/ }).check();
      },
      klaar: (pagina) => pagina.getByRole('textbox', { name: /^Netto inkomen per maand/ }),
    },
    {
      naam: 'inkomen-verbeterd',
      beschrijving: 'Het gemiddelde telt, en wat er eerder stond is nog te lezen',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetGemiddelde) },
      async handeling(pagina) {
        await pagina.getByText('Wat er eerder stond').click();
      },
      klaar: (pagina) => pagina.getByRole('listitem').getByText(/Opgegeven door de inwoner/),
    },
    {
      naam: 'buiten-de-route',
      beschrijving: 'De inwoner bleek niet alleen te wonen: geen vragen meer, wel de gegevens',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingBuitenDeRoute) },
      klaar: (pagina) => pagina.getByText('Aandacht: deze aanvraag past niet in de route.'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [LEZEN]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
  ],
};
