import type { Page } from 'playwright';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ondertekeningNogNiets, ondertekeningWmo } from '../../../apps/werkplek/src/voorbeelden/ondertekening.ts';
import { ok, type Scherm } from '../scherm.ts';

// Wie een besluit ondertekent (R-074, ADR-0052): wat er nu geldt, wat er gepland staat, een wijziging met een ingangsdag en een vraag vooraf, en
// de laatste wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerOndertekeningScherm.test.tsx`).

const WMO = '/beheer/inrichting/ondertekening/wmo';
const JEUGD = '/beheer/inrichting/ondertekening/jeugd';
const stand = { [`GET /api${WMO}`]: ok(ondertekeningWmo), [`GET /api${JEUGD}`]: ok(ondertekeningNogNiets) };

const kijkNa = async (pagina: Page) => {
  await pagina.getByRole('textbox', { name: 'Functie onder het besluit' }).fill('directeur Wmo');
  await pagina.getByLabel('Gaat in op').fill('2026-12-15');
  await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
};

export const scherm: Scherm = {
  titel: 'Wie een besluit ondertekent',
  wie: beheerder,
  toestanden: [
    {
      naam: 'wmo',
      beschrijving: 'Wat er nu geldt, wat er gepland staat, het formulier en de laatste wijzigingen',
      adres: WMO,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'nog-niets',
      beschrijving: 'Een domein waar de gemeente nog niets voor instelde, met het gevolg',
      adres: JEUGD,
      bff: stand,
      klaar: (pagina) => pagina.getByText('Er is nog niets vastgelegd.'),
    },
    {
      naam: 'wijzigen-vraag',
      beschrijving: 'De vraag vooraf: wat er verandert, en hoeveel aangeboden besluiten nog wachten',
      adres: WMO,
      bff: stand,
      handeling: kijkNa,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'dag-in-het-verleden',
      beschrijving: 'Geweigerd (422): een wijziging gaat op zijn vroegst vandaag in',
      adres: WMO,
      bff: {
        ...stand,
        [`POST /api${WMO}`]: {
          status: 422,
          lichaam: {
            message: 'Ongeldige invoer: dag in het verleden',
            error: 'Unprocessable Entity',
            statusCode: 422,
            reden: 'dag in het verleden',
          },
        },
      },
      async handeling(pagina) {
        await kijkNa(pagina);
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Kies vandaag of een latere dag/),
    },
    {
      naam: 'intrekken-vraag',
      beschrijving: 'De vraag voor het intrekken van een geplande wijziging',
      adres: WMO,
      bff: stand,
      handeling: (pagina) => pagina.getByRole('button', { name: 'Wijziging van 1 januari 2027 intrekken' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, intrekken' }),
    },
  ],
};
