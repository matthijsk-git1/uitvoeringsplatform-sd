import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  legeVerwijzingstoets,
  verwijzingstoetsBuitenHetPlatform,
  verwijzingstoetsDieTegenhoudt,
  volledigeVerwijzingstoets,
} from '../../../apps/werkplek/src/voorbeelden/jeugdverwijzingstoets.ts';
import { ok, type Scherm } from '../scherm.ts';
import { verwijzingstoetsMetKop } from '../koppen.ts';

// De toets van een verwijzing (R-113 van jeugd, ADR-0058): drie vragen in de plaats van de beoordeling, met ernaast wat de aanbieder vroeg en wat het
// systeem zelf weet. Geen vraag of de hulp nodig is.

const ID = legeVerwijzingstoets.aanvraag;
const LEZEN = `GET /api/jeugd/aanvragen/${ID}/verwijzing`;
const OPSLAAN = `PUT /api/jeugd/aanvragen/${ID}/verwijzing`;
const ADRES = `/jeugd/aanvragen/${ID}/verwijzing`;
const weigering = (statusCode: number, reden: string) => ({
  status: statusCode,
  lichaam: { message: 'Geweigerd', statusCode, reden },
});

export const scherm: Scherm = {
  titel: 'Toets van de verwijzing',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Nog niets beantwoord: de drie vragen, het verzoek en wat het systeem weet',
      adres: ADRES,
      bff: { [LEZEN]: ok(verwijzingstoetsMetKop(legeVerwijzingstoets)) },
      klaar: (pagina) => pagina.getByText(/^Beantwoord eerst de vragen/),
    },
    {
      naam: 'volledig',
      beschrijving: 'Drie keer beantwoord, en niets houdt toekennen tegen',
      adres: ADRES,
      bff: { [LEZEN]: ok(verwijzingstoetsMetKop(volledigeVerwijzingstoets)) },
      klaar: (pagina) => pagina.getByText(/^Versie 1, opgeslagen op/),
    },
    {
      naam: 'houdt-tegen',
      beschrijving: 'Opgeslagen dat het verzoek niet past: toekennen kan niet',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(verwijzingstoetsMetKop(volledigeVerwijzingstoets)),
        [OPSLAAN]: ok(verwijzingstoetsDieTegenhoudt),
      },
      async handeling(pagina) {
        const contract = pagina.getByRole('group', { name: /^Past het verzoek binnen het contract/ });
        await contract.getByRole('radio', { name: 'Nee' }).check();
        await pagina.getByRole('button', { name: 'Toets opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('De toets is opgeslagen als versie 2.'),
    },
    {
      naam: 'fout-bij-veld',
      beschrijving: 'De woonplaats zonder grond: de API weigert (422) en dat staat bij de vraag',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(verwijzingstoetsMetKop(legeVerwijzingstoets)),
        [OPSLAAN]: weigering(422, 'grond ontbreekt'),
      },
      async handeling(pagina) {
        await pagina.getByRole('radio', { name: 'In deze gemeente' }).check();
        await pagina.getByRole('button', { name: 'Toets opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('Kies waarop dat rust.'),
    },
    {
      naam: 'veranderd',
      beschrijving: 'Een ander scherm sloeg intussen op (409): niets gaat verloren',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(verwijzingstoetsMetKop(volledigeVerwijzingstoets)),
        [OPSLAAN]: weigering(409, 'beoordeling veranderd'),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Toets opslaan' }).click(),
      klaar: (pagina) => pagina.getByText(/intussen in een ander scherm opgeslagen/),
    },
    {
      naam: 'buiten-het-platform',
      beschrijving: 'Een andere verwijzer dan een arts: er valt hier niets te toetsen',
      adres: ADRES,
      bff: { [LEZEN]: ok(verwijzingstoetsMetKop(verwijzingstoetsBuitenHetPlatform)) },
      klaar: (pagina) => pagina.getByText(/Handel haar buiten het systeem af/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, het nummer bestaat niet, of een ouder deed de aanvraag: dezelfde zin',
      adres: ADRES,
      bff: { [LEZEN]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden, niet aan jou toegewezen/),
    },
  ],
};
