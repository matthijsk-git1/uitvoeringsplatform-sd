import type { Page } from 'playwright';
import { aanbodNogNiets, aanbodVlietdorp } from '../../../apps/werkplek/src/voorbeelden/aanbod.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Welke aanbieder welke hulp levert (R-075, ADR-0052): wat er geldt en gepland staat, een wijziging met vooraf wat er gebeurt, en de laatste
// wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerAanbodScherm.test.tsx`).

const ADRES = '/beheer/inrichting/aanbod';
const stand = {
  [`GET /api${ADRES}`]: ok(aanbodVlietdorp),
  [`POST /api${ADRES}/gevolgen`]: ok({ vervallen: 2, zonderBesluit: 5 }),
};

const kijkNa = async (pagina: Page) => {
  await pagina.getByRole('button', { name: 'begeleiding wijzigen' }).click();
  await pagina.getByRole('radio', { name: 'Een andere aanbieder of een ander product' }).check();
  await pagina.getByRole('combobox', { name: 'Aanbieder' }).selectOption('aanbieder-duin');
  await pagina.getByRole('textbox', { name: 'Productcode' }).fill('VB05');
  await pagina.getByLabel('Gaat in op').fill('2026-12-01');
  await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
};

export const scherm: Scherm = {
  titel: 'Welke aanbieder welke hulp levert',
  wie: beheerder,
  toestanden: [
    {
      naam: 'aanbod',
      beschrijving: 'De voorzieningen, de aanbieders voor Jeugd, de aanbieders zelf en de laatste wijzigingen',
      adres: ADRES,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'nog-niets',
      beschrijving: 'Een gemeente die nog niets instelde: eerst een aanbieder',
      adres: ADRES,
      bff: { [`GET /api${ADRES}`]: ok(aanbodNogNiets) },
      klaar: (pagina) => pagina.getByText('Er is nog niets vastgelegd.'),
    },
    {
      naam: 'wijzigen-vraag',
      beschrijving: 'De vraag vooraf: wat er verandert, en hoeveel aangeboden besluiten er vervallen',
      adres: ADRES,
      bff: stand,
      handeling: kijkNa,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'voorziening-toevoegen',
      beschrijving: 'Een nieuwe voorziening, met een fout per leeg veld',
      adres: ADRES,
      bff: stand,
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Voorziening toevoegen' }).click();
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
      },
      klaar: (pagina) => pagina.getByText('Kies een productcategorie.'),
    },
    {
      naam: 'agb-code-bestaat-al',
      beschrijving: 'Geweigerd bij het nakijken (422): een AGB-code komt één keer voor',
      adres: ADRES,
      bff: {
        ...stand,
        [`POST /api${ADRES}/gevolgen`]: {
          status: 422,
          lichaam: {
            message: 'Ongeldige invoer: agb-code bestaat al',
            error: 'Unprocessable Entity',
            statusCode: 422,
            reden: 'agb-code bestaat al',
          },
        },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Aanbieder toevoegen' }).click();
        await pagina.getByRole('textbox', { name: 'Naam' }).fill('Zorg Zuid (synthetisch)');
        await pagina.getByRole('textbox', { name: 'AGB-code' }).fill('00000001');
        await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Er is al een aanbieder met deze AGB-code/),
    },
  ],
};
