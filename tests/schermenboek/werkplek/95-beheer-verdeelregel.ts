import type { Page } from 'playwright';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { verdelingNoord, verdelingOpWijk } from '../../../apps/werkplek/src/voorbeelden/verdeelregel.ts';
import { ok, type Scherm } from '../scherm.ts';

// Hoe een team nieuwe meldingen verdeelt (R-076, ADR-0052): wat er geldt en gepland staat, een wijziging met vooraf wie er meedoet, en de laatste
// wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerVerdeelregelScherm.test.tsx`).

const NOORD = '/beheer/inrichting/verdeelregel/noord';
const ZUID = '/beheer/inrichting/verdeelregel/zuid';
const stand = {
  [`GET /api${NOORD}`]: ok(verdelingNoord),
  [`GET /api${ZUID}`]: ok(verdelingOpWijk),
  [`POST /api${NOORD}/gevolgen`]: ok({
    consulenten: { doenMee: 2, afwezig: 1, nooitIngelogd: 1 },
    meldingen: { krijgenConsulent: 3, blijvenLiggen: 1 },
  }),
};

const kijkNa = async (pagina: Page) => {
  await pagina.getByRole('radio', { name: /^Op aantal zaken/ }).check();
  await pagina.getByLabel('Gaat in op').fill('2026-12-15');
  await pagina.getByRole('button', { name: 'Wijziging nakijken' }).click();
};

export const scherm: Scherm = {
  titel: 'Hoe een team nieuwe meldingen verdeelt',
  wie: beheerder,
  toestanden: [
    {
      naam: 'team',
      beschrijving: 'Wat er nu geldt, wat er gepland staat, het formulier en de laatste wijzigingen',
      adres: NOORD,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'op-wijk',
      beschrijving: 'Een team op wijk: dat is niet te kiezen, en alleen de leverancier zet het terug',
      adres: ZUID,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'wijzigen-vraag',
      beschrijving: 'De vraag vooraf: wie er meedoet, en wat er met de nieuwe meldingen gebeurt',
      adres: NOORD,
      bff: stand,
      handeling: kijkNa,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'intussen-gewijzigd',
      beschrijving: 'Geweigerd (409): een collega wijzigde het team terwijl dit scherm openstond',
      adres: NOORD,
      bff: {
        ...stand,
        [`POST /api${NOORD}`]: {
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
