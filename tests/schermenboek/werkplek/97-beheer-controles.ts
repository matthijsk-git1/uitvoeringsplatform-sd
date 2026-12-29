import type { Page } from 'playwright';
import { controles, controlesAllesAan } from '../../../apps/werkplek/src/voorbeelden/controles.ts';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { ok, type Scherm } from '../scherm.ts';

// Welke controles er aan staan (R-078, ADR-0052): per controle wat er geldt en gepland staat, er een aanzetten met vooraf wat er vervalt, en de laatste
// wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerControlesScherm.test.tsx`).

const ADRES = '/beheer/inrichting/controles';
const CONTROLES = `GET /api${ADRES}`;
const TOETS = `POST /api${ADRES}/toets`;
const stand = { [CONTROLES]: ok(controles), [`${TOETS}/gevolgen`]: ok({ vervalt: 3 }) };

const kijkNa = async (pagina: Page) => {
  const formulier = pagina.getByRole('form', { name: 'Toets bij de Wmo aanzetten' });
  await formulier.getByLabel('Gaat aan op').fill('2026-12-15');
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
};

export const scherm: Scherm = {
  titel: 'De controles van de gemeente',
  wie: beheerder,
  toestanden: [
    {
      naam: 'controles',
      beschrijving:
        'Per controle of ze aan staat, wat er gepland staat en, als ze uit staat, het formulier; onderaan de laatste wijzigingen',
      adres: ADRES,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'alles-aan',
      beschrijving: 'Een gemeente waar elke controle aan staat: er is niets aan te zetten',
      adres: ADRES,
      bff: { [CONTROLES]: ok(controlesAllesAan) },
      klaar: (pagina) => pagina.getByText('Er is nog niets vastgelegd.'),
    },
    {
      naam: 'aanzetten-vraag',
      beschrijving: 'De vraag vooraf: hoeveel aangeboden besluiten er vervallen als de toets aangaat',
      adres: ADRES,
      bff: stand,
      handeling: kijkNa,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, aanzetten' }),
    },
    {
      naam: 'intussen-gewijzigd',
      beschrijving: 'Geweigerd (409): een collega wijzigde de controle terwijl dit scherm openstond',
      adres: ADRES,
      bff: {
        ...stand,
        [`${TOETS}/aanzetten`]: {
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
        await pagina.getByRole('button', { name: 'Ja, aanzetten' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Een collega wijzigde dit intussen/),
    },
  ],
};
