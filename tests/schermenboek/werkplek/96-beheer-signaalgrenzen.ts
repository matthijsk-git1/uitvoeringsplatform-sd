import type { Page } from 'playwright';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { signaalgrenzen, signaalgrenzenNogNiets } from '../../../apps/werkplek/src/voorbeelden/signaalgrenzen.ts';
import { ok, type Scherm } from '../scherm.ts';

// Vanaf hoeveel dagen een termijn op "Let op" staat (R-077, ADR-0052): per termijn wat er geldt en gepland staat, een wijziging met vooraf de aantallen,
// en de laatste wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerSignaalgrenzenScherm.test.tsx`).

const ADRES = '/beheer/inrichting/signaalgrenzen';
const GRENZEN = `GET /api${ADRES}`;
const ONDERZOEK = `POST /api${ADRES}/wmo-onderzoek`;
const stand = {
  [GRENZEN]: ok(signaalgrenzen),
  [`${ONDERZOEK}/gevolgen`]: ok({ lopend: 12, letOpNu: 6, letOpStraks: 3 }),
};

const kijkNa = async (pagina: Page) => {
  const formulier = pagina.getByRole('form', { name: 'Onderzoek bij de Wmo wijzigen' });
  await formulier.getByRole('combobox', { name: '“Let op” bij' }).selectOption('14');
  await formulier.getByLabel('Gaat in op').fill('2026-12-15');
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
};

export const scherm: Scherm = {
  titel: 'De signaalgrenzen van de gemeente',
  wie: beheerder,
  toestanden: [
    {
      naam: 'grenzen',
      beschrijving:
        'Per termijn wat er nu geldt, wat er gepland staat en het formulier; onderaan de laatste wijzigingen',
      adres: ADRES,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'nog-niets-gekozen',
      beschrijving: 'Een gemeente met alleen de Wmo, die nog niets koos: dan gelden de vaste aantallen',
      adres: ADRES,
      bff: { [GRENZEN]: ok(signaalgrenzenNogNiets) },
      klaar: (pagina) => pagina.getByText('Er is nog niets vastgelegd.'),
    },
    {
      naam: 'wijzigen-vraag',
      beschrijving: 'De vraag vooraf: hoeveel zaken er nu en met de nieuwe grens op "Let op" staan',
      adres: ADRES,
      bff: stand,
      handeling: kijkNa,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'intussen-gewijzigd',
      beschrijving: 'Geweigerd (409): een collega wijzigde de grens terwijl dit scherm openstond',
      adres: ADRES,
      bff: {
        ...stand,
        [ONDERZOEK]: {
          status: 409,
          lichaam: {
            message: 'Ongeldige invoer: intussen gewijzigd',
            error: 'Conflict',
            statusCode: 409,
            reden: 'intussen gewijzigd',
          },
        },
      },
      async handeling(pagina) {
        await kijkNa(pagina);
        await pagina.getByRole('button', { name: 'Ja, wijzigen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Een collega wijzigde dit intussen/),
    },
  ],
};
