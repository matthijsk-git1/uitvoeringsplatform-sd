import { goedkeurder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { geenVoorstellen, voorstellen } from '../../../apps/werkplek/src/voorbeelden/voorstellen.ts';
import { ok, type Scherm } from '../scherm.ts';

// Voorstellen beoordelen (R-079, ADR-0052): wat een beheerder voorstelt, met de reden en de gevolgen, en goedkeuren of afwijzen. De voorbeelden zijn die van
// de componenttests (`apps/werkplek/src/GoedkeurenScherm.test.tsx`).

const ADRES = '/beheer/goedkeuren';
const VOORSTELLEN = 'GET /api/beheer/voorstellen';
const stand = { [VOORSTELLEN]: ok(voorstellen) };
const TITEL = 'Toets bij de Wmo: uitzetten vanaf 4 januari 2027';

export const scherm: Scherm = {
  titel: 'Voorstellen goedkeuren',
  wie: goedkeurder,
  toestanden: [
    {
      naam: 'voorstellen',
      beschrijving:
        'Een voorstel van een collega, een eigen voorstel zonder knoppen, en wat er met eerdere voorstellen gebeurde',
      adres: ADRES,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Eerdere voorstellen' }),
    },
    {
      naam: 'geen-voorstellen',
      beschrijving: 'Er wacht niets op een oordeel',
      adres: ADRES,
      bff: { [VOORSTELLEN]: ok(geenVoorstellen) },
      klaar: (pagina) => pagina.getByText('Er wacht geen voorstel op je oordeel.'),
    },
    {
      naam: 'goedkeuren-vraag',
      beschrijving: 'De vraag vóór het goedkeuren: vanaf wanneer het geldt',
      adres: ADRES,
      bff: stand,
      handeling: (pagina) => pagina.getByRole('button', { name: `Goedkeuren: ${TITEL}` }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, goedkeuren' }),
    },
    {
      naam: 'afwijzen-zonder-reden',
      beschrijving: 'Afwijzen vraagt een reden',
      adres: ADRES,
      bff: stand,
      async handeling(pagina) {
        await pagina.getByRole('button', { name: `Afwijzen: ${TITEL}` }).click();
        await pagina.getByRole('form').getByRole('button', { name: 'Afwijzen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een reden in.'),
    },
  ],
};
