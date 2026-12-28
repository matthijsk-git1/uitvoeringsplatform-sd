import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  halveBeoordeling,
  legeBeoordeling,
  volledigeBeoordeling,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbeoordeling.ts';
import { ok, type Scherm } from '../scherm.ts';
import { beoordelingMetKop } from '../koppen.ts';

// De beoordeling van een aanvraag voor jeugdhulp (R-042 van jeugd): zes onderdelen en onder wiens verantwoordelijkheid. Elke
// keer opslaan is een versie; onvolledig mag. De ouder ziet haar niet.

const ID = legeBeoordeling.aanvraag;
const LEZEN = `GET /api/jeugd/aanvragen/${ID}/beoordeling`;
const OPSLAAN = `PUT /api/jeugd/aanvragen/${ID}/beoordeling`;
const ADRES = `/jeugd/aanvragen/${ID}/beoordeling`;
const weigering = (statusCode: number, reden: string) => ({
  status: statusCode,
  lichaam: { message: 'Geweigerd', statusCode, reden },
});

export const scherm: Scherm = {
  titel: 'Beoordeling jeugdhulp',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Nog niets opgeslagen: alle onderdelen, en wat er ontbreekt',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetKop(legeBeoordeling)) },
      klaar: (pagina) => pagina.getByText(/^Er is nog niets opgeslagen/),
    },
    {
      naam: 'opgeslagen',
      beschrijving: 'Onvolledig opgeslagen als versie 1, met wat er nog ontbreekt',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetKop(legeBeoordeling)), [OPSLAAN]: ok(halveBeoordeling) },
      async handeling(pagina) {
        await pagina.getByLabel('Hulpvraag').fill(halveBeoordeling.hulpvraag);
        await pagina.getByLabel('Problemen').fill(halveBeoordeling.problemen);
        await pagina.getByRole('button', { name: 'Beoordeling opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('De beoordeling is opgeslagen als versie 1.'),
    },
    {
      naam: 'volledig',
      beschrijving: 'Alle onderdelen ingevuld',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetKop(volledigeBeoordeling)) },
      klaar: (pagina) => pagina.getByText(/^Versie 2, opgeslagen op/),
    },
    {
      naam: 'met-nummer',
      beschrijving: 'Een registratienummer bij de verantwoordelijke: de API weigert (422)',
      adres: ADRES,
      bff: {
        [LEZEN]: ok(beoordelingMetKop(volledigeBeoordeling)),
        [OPSLAAN]: weigering(422, 'verantwoordelijke met een nummer'),
      },
      async handeling(pagina) {
        await pagina.getByLabel('Verantwoordelijke').fill('jeugdprofessional 123');
        await pagina.getByRole('button', { name: 'Beoordeling opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('Schrijf alleen de functie op, zonder cijfers.'),
    },
    {
      naam: 'veranderd',
      beschrijving: 'Een ander scherm sloeg intussen op (409): niets gaat verloren',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetKop(halveBeoordeling)), [OPSLAAN]: weigering(409, 'beoordeling veranderd') },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Beoordeling opslaan' }).click(),
      klaar: (pagina) => pagina.getByText(/intussen in een ander scherm opgeslagen/),
    },
    {
      naam: 'sessie-verlopen',
      beschrijving: 'De sessie verliep tijdens het schrijven (401): bovenaan, zoals op elk scherm, hoe je verder kunt',
      adres: ADRES,
      bff: { [LEZEN]: ok(beoordelingMetKop(volledigeBeoordeling)), [OPSLAAN]: { status: 401 } },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Beoordeling opslaan' }).click(),
      klaar: (pagina) => pagina.getByText(/^Je sessie is verlopen/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet',
      adres: ADRES,
      bff: { [LEZEN]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
  ],
};
