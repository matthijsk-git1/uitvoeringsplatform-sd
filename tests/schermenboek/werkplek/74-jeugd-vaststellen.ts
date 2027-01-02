import type { Page } from 'playwright';
import { jeugdbesluitvormer } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  jeugdbesluitBekendgemaakt,
  jeugdbesluitVastgesteldVoorPost,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit-vastgesteld.ts';
import {
  afwijzingTerVaststelling,
  naVerwijzingTerVaststelling,
  nietBehandelenTerVaststelling,
  terVaststelling,
  terVaststellingMetBezwaar,
  terVaststellingNaTwaalf,
  terVaststellingPerPost,
  terVaststellingZonderBericht,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit-ter-vaststelling.ts';
import { ok, type Scherm } from '../scherm.ts';

// Een besluit van Jeugd vaststellen en bekendmaken (R-043 van jeugd): de jeugdbesluitvormer leest het voorstel, de beoordeling, het
// gezag en de woonplaats. De API vraagt bij het vaststellen opnieuw wie het gezag heeft.

const ADRES = '/jeugd/besluiten/JA-1';
const EEN = 'GET /api/jeugd/besluiten/JA-1';
const VASTSTELLEN = 'POST /api/jeugd/besluiten/JA-1/vaststellen';
const TERUGSTUREN = 'POST /api/jeugd/besluiten/JA-1/terugsturen';
const vraag = (pagina: Page) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken', exact: true }).click();
async function stelVast(pagina: Page): Promise<void> {
  await vraag(pagina);
  await pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }).click();
}

export const scherm: Scherm = {
  titel: 'Besluit vaststellen (jeugd)',
  wie: jeugdbesluitvormer,
  toestanden: [
    {
      naam: 'te-lezen',
      beschrijving: 'Wat de consulent voorstelt, de beoordeling, het gezag en de woonplaats',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststelling) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }),
    },
    {
      naam: 'bevestigen',
      beschrijving: 'De vraag vooraf: vaststellen kan niet worden teruggedraaid',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststelling) },
      handeling: vraag,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Vastgesteld en bekendgemaakt, met de dagtekening en de laatste dag voor bezwaar',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststelling), [VASTSTELLEN]: ok(jeugdbesluitBekendgemaakt) },
      handeling: stelVast,
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het besluit is vastgesteld/),
    },
    {
      naam: 'afwijzing',
      beschrijving: 'Een afwijzing: de gronden, en wat de ouder op de afwijkende gegevens zei (R-093, R-094)',
      adres: ADRES,
      bff: { [EEN]: ok(afwijzingTerVaststelling) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Reactie van de ouder' }),
    },
    {
      naam: 'niet-behandelen',
      beschrijving: 'Niet behandelen wacht op vaststellen: wat er ontbreekt, en tot wanneer het nog kan (R-094)',
      adres: ADRES,
      bff: { [EEN]: ok(nietBehandelenTerVaststelling) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Aanvulling van de aanvraag' }),
    },
    {
      naam: 'per-post',
      beschrijving: 'De ouder stemde niet in met het portaal: vaststellen maakt het besluit nog niet bekend',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststellingPerPost) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Vaststellen', exact: true }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vaststellen' }),
    },
    {
      naam: 'per-post-na-twaalf',
      beschrijving: 'De ouder stemde in, maar het kind is intussen twaalf: het besluit gaat toch per post',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststellingNaTwaalf) },
      klaar: (pagina) => pagina.getByText(/^Het kind is twaalf of ouder/),
    },
    {
      naam: 'vastgesteld-per-post',
      beschrijving: 'Vastgesteld; de consulent verstuurt het besluit per post',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststellingPerPost), [VASTSTELLEN]: ok(jeugdbesluitVastgesteldVoorPost) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Vaststellen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, vaststellen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/De consulent verstuurt het per post/),
    },
    {
      naam: 'zonder-bericht',
      beschrijving: 'De consulent koos voor geen bericht naar de aanbieder: de besluitvormer leest de reden',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststellingZonderBericht) },
      klaar: (pagina) => pagina.getByText(/^Zonder bericht\. Reden van de consulent/),
    },
    {
      naam: 'bezwaar',
      beschrijving: 'Na het aanbieden kwam er bezwaar van de andere ouder: vaststellen kan niet, terugsturen wel',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststellingMetBezwaar) },
      klaar: (pagina) => pagina.getByText(/^Vaststellen kan nu niet\./),
    },
    {
      naam: 'terugsturen',
      beschrijving: 'Terug naar de consulent, met een reden: zonder reden gaat er niets weg',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststelling) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Terugsturen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Vul een reden in/),
    },
    {
      naam: 'teruggestuurd',
      beschrijving: 'Teruggestuurd: de consulent is aan zet, en de beslistermijn loopt door',
      adres: ADRES,
      bff: { [EEN]: ok(terVaststelling), [TERUGSTUREN]: ok({ id: 'JA-1' }) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Terugsturen', exact: true }).click();
        await pagina
          .getByLabel('Reden van het terugsturen')
          .fill('Leg uit waarom twee uur per week genoeg is. (synthetisch)');
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het besluit is teruggestuurd/),
    },
    {
      naam: 'na-verwijzing',
      beschrijving:
        'Na een verwijzing (R-113, R-114): de toets in de plaats van de beoordeling, en wie een brief krijgt',
      adres: ADRES,
      bff: { [EEN]: ok(naVerwijzingTerVaststelling) },
      klaar: (pagina) => pagina.getByText('Verwezen door'),
    },
    {
      naam: 'geen-gezag-meer',
      beschrijving: 'De gezagsbron zegt nu dat de ouder geen gezag heeft (422): niets vastgesteld',
      adres: ADRES,
      bff: {
        [EEN]: ok(terVaststelling),
        [VASTSTELLEN]: {
          status: 422,
          lichaam: { message: 'aanvrager niet bevoegd', statusCode: 422, reden: 'aanvrager niet bevoegd' },
        },
      },
      handeling: stelVast,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Het besluit is niet vastgesteld\./),
    },
    {
      naam: 'wacht-niet-meer',
      beschrijving: 'Intussen bekendgemaakt, of weer bij de consulent (409)',
      adres: ADRES,
      bff: { [EEN]: { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'concept veranderd' } } },
      klaar: (pagina) => pagina.getByText(/^Dit besluit wacht niet meer op vaststellen/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aangeboden, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [EEN]: { status: 404 } },
      klaar: (pagina) =>
        pagina.getByRole('alert').getByText(/niet gevonden, of het wacht niet op vaststellen door jou/),
    },
  ],
};
