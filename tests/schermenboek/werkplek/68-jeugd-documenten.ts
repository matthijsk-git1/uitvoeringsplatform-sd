import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { geenJeugddocumenten, jeugddocumenten } from '../../../apps/werkplek/src/voorbeelden/jeugddocumenten.ts';
import { ok, type Scherm } from '../scherm.ts';

// De documenten bij een aanvraag voor jeugdhulp (R-042 van jeugd): de lijst en het vrijgeven van de Wmo, met een soort uit een
// eigen lijst en zonder omschrijving.

const LIJST = 'GET /api/jeugd/aanvragen/JA-1/documenten';
const VRIJGEVEN = 'POST /api/jeugd/aanvragen/JA-1/documenten/JD-2/vrijgeven';
const ADRES = '/jeugd/aanvragen/JA-1/documenten';
const KNOP = 'Vrijgeven: 2. Verslag van een hulpverlener';

export const scherm: Scherm = {
  titel: 'Documenten jeugdhulp',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Eén document gedeeld met de ouder, één nog niet',
      adres: ADRES,
      bff: { [LIJST]: ok(jeugddocumenten) },
      klaar: (pagina) => pagina.getByRole('button', { name: KNOP }),
    },
    {
      naam: 'leeg',
      beschrijving: 'Nog geen documenten',
      adres: ADRES,
      bff: { [LIJST]: ok(geenJeugddocumenten) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen documenten bij deze aanvraag.'),
    },
    {
      naam: 'bevestigen',
      beschrijving: 'Vrijgeven kan niet terug: eerst de vraag',
      adres: ADRES,
      bff: { [LIJST]: ok(jeugddocumenten) },
      handeling: (pagina) => pagina.getByRole('button', { name: KNOP }).click(),
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Vrijgeven aan de ouder' }),
    },
    {
      naam: 'vrijgegeven',
      beschrijving: 'Vrijgegeven aan de ouder die aanvroeg',
      adres: ADRES,
      bff: {
        [LIJST]: ok(jeugddocumenten),
        [VRIJGEVEN]: ok({ ...jeugddocumenten.documenten[1], vrijgegevenOp: '2027-02-17T10:00:00.000Z' }),
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: KNOP }).click();
        await pagina.getByRole('button', { name: 'Ja, vrijgeven' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/is vrijgegeven aan de ouder/),
    },
    {
      naam: 'zonder-invoer',
      beschrijving: 'Toevoegen zonder bestand en soort: de fouten bij de velden',
      adres: ADRES,
      bff: { [LIJST]: ok(geenJeugddocumenten) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Document toevoegen' }).click(),
      klaar: (pagina) => pagina.getByText('Kies de soort.'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet',
      adres: ADRES,
      bff: { [LIJST]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
  ],
};
