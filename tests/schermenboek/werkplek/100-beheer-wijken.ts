import type { Page } from 'playwright';
import { beheerder } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { wijken, wijkenNogNietIngelezen, wijkenVerouderd } from '../../../apps/werkplek/src/voorbeelden/wijken.ts';
import { ok, type Scherm } from '../scherm.ts';

// Welk team de nieuwe meldingen uit een wijk krijgt (R-082, ADR-0027): per wijk het team en wat er gepland staat, een wijziging met vooraf wat er verandert, en
// de laatste wijzigingen. De voorbeelden zijn die van de componenttests (`apps/werkplek/src/BeheerWijkenScherm.test.tsx`).

const ADRES = '/beheer/inrichting/wijken';
const WIJKEN = `GET /api${ADRES}`;
const stand = { [WIJKEN]: ok(wijken) };

const open = (wijk: string) => (pagina: Page) =>
  pagina.getByRole('button', { name: `Team van ${wijk} wijzigen` }).click();
const kijkNa = async (pagina: Page) => {
  await open('Centrum')(pagina);
  const formulier = pagina.getByRole('form', { name: 'Team van Centrum wijzigen' });
  await formulier.getByRole('combobox', { name: 'Team' }).selectOption({ label: 'Team Zuid' });
  await formulier.getByLabel('Gaat in op').fill('2026-12-15');
  await formulier.getByRole('button', { name: 'Wijziging nakijken' }).click();
};

export const scherm: Scherm = {
  titel: 'De wijken en hun team',
  wie: beheerder,
  toestanden: [
    {
      naam: 'wijken',
      beschrijving:
        'Per wijk het team en wat er gepland staat: ook een wijk zonder team, en een die niet meer in de tabel staat; onderaan de laatste wijzigingen',
      adres: ADRES,
      bff: stand,
      klaar: (pagina) => pagina.getByRole('table', { name: 'Laatste wijzigingen' }),
    },
    {
      naam: 'nog-geen-tabel',
      beschrijving: 'De leverancier las de tabel van het CBS nog niet in: alle nieuwe meldingen gaan naar één team',
      adres: ADRES,
      bff: { [WIJKEN]: ok(wijkenNogNietIngelezen) },
      klaar: (pagina) => pagina.getByText(/^Er is nog geen tabel met wijken/),
    },
    {
      naam: 'oude-tabel',
      beschrijving: 'De tabel is meer dan vijftien maanden oud, met wat de beheerder dan doet',
      adres: ADRES,
      bff: { [WIJKEN]: ok(wijkenVerouderd) },
      klaar: (pagina) => pagina.getByText(/^De tabel met wijken is ouder dan een jaar/),
    },
    {
      naam: 'wijk-met-geplande-wijziging',
      beschrijving: 'Het formulier onder een wijk waar al iets gepland staat, met intrekken',
      adres: ADRES,
      bff: stand,
      handeling: open('Havenkwartier'),
      klaar: (pagina) => pagina.getByRole('table', { name: 'Gepland voor Havenkwartier' }),
    },
    {
      naam: 'wijzigen-vraag',
      beschrijving:
        'De vraag vooraf: waar nieuwe meldingen heen gaan, dat de rest blijft liggen, en dat dit team niet automatisch verdeelt',
      adres: ADRES,
      bff: stand,
      handeling: kijkNa,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, wijzigen' }),
    },
    {
      naam: 'intussen-gewijzigd',
      beschrijving: 'Geweigerd (409): een collega wijzigde de wijk terwijl dit scherm openstond',
      adres: ADRES,
      bff: {
        ...stand,
        [`POST /api${ADRES}/0518Z1`]: {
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
