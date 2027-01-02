import {
  bijstandszaak,
  bijstandszaakBuitenDeRoute,
  bijstandszaakInBehandeling,
  bijstandszaakOpPapier,
  bijstandszaakStukkenPerPost,
  bijstandszaakWachtOpStukken,
} from '../../../apps/werkplek/src/voorbeelden/bijstandszaak.ts';
import { inkomensconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Eén aanvraag voor bijzondere bijstand, voor de inkomensconsulent bij wie ze ligt (R-062 en R-072 van inkomen): wat de inwoner opgaf, de termijn
// en de documenten. Het rekeningnummer staat er niet. Zonder toegang hetzelfde als bij een nummer dat niet bestaat.

const ZAAK = `GET /api/inkomen/aanvragen/${bijstandszaak.id}`;
const ADRES = `/bijstand/aanvragen/${bijstandszaak.id}`;

export const scherm: Scherm = {
  titel: 'Aanvraag bijzondere bijstand',
  wie: inkomensconsulent,
  toestanden: [
    {
      naam: 'toegewezen',
      beschrijving: 'Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaak) },
      klaar: (pagina) => pagina.getByRole('button', { name: `Oppakken aanvraag ${bijstandszaak.zaaknummer}` }),
    },
    {
      naam: 'in-behandeling',
      beschrijving: 'Opgepakt, met het besluit van de Raad als document om op te halen',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakInBehandeling) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Besluit van de Raad voor Rechtsbijstand' }),
    },
    {
      naam: 'om-stukken-vragen',
      beschrijving: 'Om stukken vragen: welke, en tot wanneer; zonder dag verstuurd',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakInBehandeling) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Om stukken vragen' }).click();
        await pagina.getByRole('button', { name: 'Vraag versturen' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een bestaande dag in.'),
    },
    {
      naam: 'wacht-op-stukken',
      beschrijving: 'Om stukken gevraagd via het portaal: de termijn staat stil',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakWachtOpStukken) },
      klaar: (pagina) => pagina.getByText('Nog niet ontvangen.').first(),
    },
    {
      naam: 'stukken-per-post',
      beschrijving: 'Dezelfde vraag voor wie geen berichten via het portaal wil: de brief om af te drukken',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakStukkenPerPost) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Brief afdrukken' }),
    },
    {
      naam: 'buiten-de-route',
      beschrijving: 'Past niet in de route: waarom, en dat het geen reden is om af te wijzen',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakBuitenDeRoute) },
      klaar: (pagina) => pagina.getByText('Aandacht: deze aanvraag past niet in de route.'),
    },
    {
      naam: 'op-papier',
      beschrijving:
        'Een aanvraag op papier van het kantoor van de advocaat: hoe ze binnenkwam, wat de brief niet zei en de vraag erom',
      adres: ADRES,
      bff: { [ZAAK]: ok(bijstandszaakOpPapier) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Om stukken vragen' }).click(),
      klaar: (pagina) => pagina.getByLabel('Opgave van het vermogen'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [ZAAK]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De aanvraag is niet op te halen',
      adres: ADRES,
      bff: { [ZAAK]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
  ],
};
