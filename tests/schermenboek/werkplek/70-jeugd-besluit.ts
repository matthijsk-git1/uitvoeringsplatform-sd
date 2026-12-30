import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  aangebodenJeugdbesluit,
  andereProductcodeJeugdbesluit,
  bekendgemaaktJeugdbesluit,
  conceptJeugdbesluit,
  gestopteAanbiederJeugdbesluit,
  ingetrokkenJeugdbesluit,
  jeugdbesluitZonderOndertekening,
  leegJeugdbesluit,
  opnieuwAanTeBiedenJeugdbesluit,
  perPostVerstuurdJeugdbesluit,
  teruggestuurdJeugdbesluit,
  teVersturenJeugdbesluit,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit.ts';
import { jeugdbesluitBrief } from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit-brief.ts';
import { ok, type Scherm } from '../scherm.ts';
import { jeugdbesluitMetKop } from '../koppen.ts';

// Het besluit op een aanvraag voor jeugdhulp voorbereiden (R-043 van jeugd): de jeugdconsulent slaat een concept op en biedt het
// aan. Wat ontbreekt en wat in de weg staat, zegt de API.

const ADRES = '/jeugd/aanvragen/JA-1/besluit';
const BESLUIT = 'GET /api/jeugd/aanvragen/JA-1/besluit';
const OPSLAAN = 'PUT /api/jeugd/aanvragen/JA-1/besluit';
const AANBIEDEN = 'POST /api/jeugd/aanvragen/JA-1/besluit/aanbieden';
const BRIEF = 'POST /api/jeugd/aanvragen/JA-1/besluit/brief';
const VERZENDING = 'POST /api/jeugd/aanvragen/JA-1/besluit/verzending';
const geweigerd = (status: number, reden: string, extra: object = {}) => ({
  status,
  lichaam: { message: reden, statusCode: status, reden, ...extra },
});

export const scherm: Scherm = {
  titel: 'Besluit voorbereiden (jeugd)',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'leeg',
      beschrijving: 'Nog niets opgeslagen: wat er nog moet, ook in de beoordeling en bij de woonplaats',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(leegJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/^Nog niet ingevuld:/),
    },
    {
      naam: 'concept',
      beschrijving: 'Alles ingevuld en opgeslagen: aanbieden kan',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }),
    },
    {
      naam: 'fout-bij-veld',
      beschrijving: 'De einddatum ligt voor de ingangsdatum: de API weigert (422) en dat staat bij het veld',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)),
        [OPSLAAN]: geweigerd(422, 'einddatum voor de ingangsdatum'),
      },
      async handeling(pagina) {
        await pagina.getByLabel('Einddatum').fill('2027-01-01');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText('De einddatum ligt voor de ingangsdatum.'),
    },
    {
      naam: 'geen-bericht-mogelijk',
      beschrijving:
        'Aanbieden geweigerd (422): zonder contactgegeven van de ouder is er geen bericht voor de aanbieder',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)),
        [AANBIEDEN]: geweigerd(422, 'onvolledig', { ontbreekt: ['contactgegeven van de ouder'] }),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }).click(),
      klaar: (pagina) => pagina.getByText(/^Het besluit is niet aangeboden\. De ouder deelt/),
    },
    {
      naam: 'aangeboden',
      beschrijving: 'Aangeboden: een ander stelt het vast',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)), [AANBIEDEN]: ok(aangebodenJeugdbesluit) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Het besluit is aangeboden/),
    },
    {
      naam: 'opnieuw-aanbieden',
      beschrijving: 'Na het aanbieden wijzigde de gemeente wie er ondertekent: opnieuw aanbieden (R-043)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(opnieuwAanTeBiedenJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/^Het concept wacht niet meer op vaststellen/),
    },
    {
      naam: 'andere-productcode',
      beschrijving: 'Na het aanbieden wijzigde de gemeente de productcode van de aanbieder: opnieuw aanbieden (R-043)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(andereProductcodeJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/^Het concept wacht niet meer op vaststellen/),
    },
    {
      naam: 'aanbieder-stopt',
      beschrijving:
        'Na het aanbieden legde de gemeente een laatste dag vast voor de aanbieder, vóór de ingangsdatum (R-043)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(gestopteAanbiederJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/^Het concept wacht niet meer op vaststellen/),
    },
    {
      naam: 'teruggestuurd',
      beschrijving: 'De jeugdbesluitvormer stuurde het terug: de reden, en aanpassen of opnieuw aanbieden (R-043)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(teruggestuurdJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/teruggestuurd op/),
    },
    {
      naam: 'niet-aangeboden',
      beschrijving: 'Aanbieden geweigerd: het kind heeft zijn woonplaats in een andere gemeente',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)),
        [AANBIEDEN]: geweigerd(422, 'woonplaats in een andere gemeente'),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }).click(),
      klaar: (pagina) => pagina.getByText(/^Het besluit is niet aangeboden\./),
    },
    {
      naam: 'zonder-ondertekening',
      beschrijving: 'De gemeente stelde voor Jeugd geen functie en mandaatbesluit in: aanbieden kan niet (R-043)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(jeugdbesluitZonderOndertekening)) },
      klaar: (pagina) => pagina.getByText('Houdt het besluit tegen: ondertekening niet ingesteld.'),
    },
    {
      naam: 'datum-valt-op',
      beschrijving: 'Een ingangsdatum ver na de aanvraag: het scherm noemt dat, en opslaan kan gewoon',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)) },
      handeling: (pagina) => pagina.getByLabel('Ingangsdatum').fill('2072-03-08'),
      klaar: (pagina) => pagina.getByText(/^De ingangsdatum, 8 maart 2072, ligt/),
    },
    {
      naam: 'veranderd',
      beschrijving: 'Intussen in een ander scherm opgeslagen (409): wat hier is geschreven blijft staan',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(conceptJeugdbesluit)), [OPSLAAN]: geweigerd(409, 'concept veranderd') },
      async handeling(pagina) {
        await pagina.getByLabel('Motivering').fill('Een andere motivering. (synthetisch)');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Het concept is niet opgeslagen\./),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Het besluit zoals de ouder het kreeg, om te lezen',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(bekendgemaaktJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/^Op uw aanvraag van/),
    },
    {
      naam: 'nog-te-versturen',
      beschrijving: 'Vastgesteld voor een ouder zonder berichten via het portaal: het besluit moet nog op de post',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenJeugdbesluit)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }),
    },
    {
      naam: 'brief',
      beschrijving: 'De brief om af te drukken, zonder adres; op papier staat alleen de brief',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenJeugdbesluit)), [BRIEF]: ok(jeugdbesluitBrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Brief afdrukken' }),
    },
    {
      naam: 'brief-geweigerd',
      beschrijving: 'De ouder heeft nu geen gezag meer (422): geen brief',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenJeugdbesluit)),
        [BRIEF]: geweigerd(422, 'aanvrager niet bevoegd'),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^De brief is niet geopend\./),
    },
    {
      naam: 'verzending-bevestigen',
      beschrijving: 'De vraag vooraf: de verzending vastleggen kan niet worden teruggedraaid',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenJeugdbesluit)) },
      async handeling(pagina) {
        await pagina.getByLabel('Dag waarop de brief is verstuurd').fill('2027-02-23');
        await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, het besluit is verstuurd' }),
    },
    {
      naam: 'verzenddag-geweigerd',
      beschrijving: 'Op die dag was de brief nog niet geopend (422): bij het veld',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenJeugdbesluit)),
        [VERZENDING]: geweigerd(422, 'brief nog niet geopend'),
      },
      async handeling(pagina) {
        await pagina.getByLabel('Dag waarop de brief is verstuurd').fill('2027-02-23');
        await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
        await pagina.getByRole('button', { name: 'Ja, het besluit is verstuurd' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Op die dag was de brief nog niet geopend\./),
    },
    {
      naam: 'per-post-verstuurd',
      beschrijving: 'Per post verstuurd: de dag, en vanaf wanneer bezwaar kan',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(perPostVerstuurdJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText('Per post verstuurd op'),
    },
    {
      naam: 'ingetrokken',
      beschrijving: 'De ouder trok de aanvraag in: alleen lezen, en er komt geen besluit (R-049)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(ingetrokkenJeugdbesluit)) },
      klaar: (pagina) => pagina.getByText(/ingetrokken/).first(),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [BESLUIT]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
  ],
};
