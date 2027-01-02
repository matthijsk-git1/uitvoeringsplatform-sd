import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import {
  aangebodenJeugdbesluit,
  aanvulbriefNogNietOpDePost,
  aanvulbriefNooitGeopend,
  aanvullingVanDeOuderAfwachten,
  aanvullingVanDeOuderNietOpTijd,
  bekendgemaaktNietBehandelen,
  afwijzendJeugdbesluit,
  afwijzingZonderPassendeWoonplaats,
  bekendgemaakteJeugdafwijzing,
  jeugdbesluitZonderVerordeningsartikel,
  ouderEerstLatenReageren,
  reactieVanDeOuderAfwachten,
  teVersturenJeugdafwijzing,
  vraagAanDeOuderNogNietOpDePost,
  andereProductcodeJeugdbesluit,
  bekendgemaaktJeugdbesluit,
  bekendgemaaktNaVerwijzing,
  conceptNaVerwijzing,
  leegBesluitNaVerwijzing,
  teVersturenNaVerwijzing,
  conceptJeugdbesluit,
  geslotenJeugdbesluit,
  gestopteAanbiederJeugdbesluit,
  ingetrokkenJeugdbesluit,
  jeugdbesluitZonderOndertekening,
  leegJeugdbesluit,
  opnieuwAanTeBiedenJeugdbesluit,
  perPostVerstuurdJeugdbesluit,
  teruggestuurdJeugdbesluit,
  teVersturenJeugdbesluit,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit.ts';
import {
  briefNaVerwijzing,
  jeugdafwijzingsbrief,
  jeugdbesluitBrief,
} from '../../../apps/werkplek/src/voorbeelden/jeugdbesluit-brief.ts';
import { jeugdaanvulbrief } from '../../../apps/werkplek/src/voorbeelden/jeugdaanvulbrief.ts';
import { jeugdreactiebrief } from '../../../apps/werkplek/src/voorbeelden/jeugdreactiebrief.ts';
import { ok, type Scherm } from '../scherm.ts';
import { jeugdbesluitMetKop } from '../koppen.ts';

// Het besluit op een aanvraag voor jeugdhulp voorbereiden (R-043 van jeugd): de jeugdconsulent slaat een concept op en biedt het
// aan. Wat ontbreekt en wat in de weg staat, zegt de API.

const ADRES = '/jeugd/aanvragen/JA-1/besluit';
const BESLUIT = 'GET /api/jeugd/aanvragen/JA-1/besluit';
const OPSLAAN = 'PUT /api/jeugd/aanvragen/JA-1/besluit';
const AANBIEDEN = 'POST /api/jeugd/aanvragen/JA-1/besluit/aanbieden';
const BRIEF = 'POST /api/jeugd/aanvragen/JA-1/besluit/brief';
const BRIEF_AAN_OLGA = 'POST /api/jeugd/aanvragen/JA-1/besluit/brief/p-olga';
const REACTIEBRIEF = 'POST /api/jeugd/aanvragen/JA-1/besluit/reactieverzoek/brief';
const AANVULBRIEF = 'POST /api/jeugd/aanvragen/JA-1/besluit/aanvulverzoek/brief';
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
      naam: 'afwijzen',
      beschrijving: 'Een afwijzing: de gronden met hun artikel, wat er is gevraagd en wanneer (R-093)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(afwijzendJeugdbesluit)) },
      klaar: (pagina) => pagina.getByLabel('Wat vroeg de gemeente?'),
    },
    {
      naam: 'afwijzen-zonder-artikel',
      beschrijving:
        'De gemeente vulde het artikel uit haar verordening niet in: eigen mogelijkheden is geen grond (R-093)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(jeugdbesluitZonderVerordeningsartikel)) },
      handeling: (pagina) => pagina.getByRole('radio', { name: 'Afwijzen' }).check(),
      klaar: (pagina) => pagina.getByText(/de gemeente vulde het artikel uit haar verordening daarover niet in/),
    },
    {
      naam: 'gronden-en-woonplaats',
      beschrijving: 'De gronden passen niet bij de vastgelegde woonplaats: dat houdt het besluit tegen (R-093)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(afwijzingZonderPassendeWoonplaats)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Naar de gronden' }),
    },
    {
      naam: 'eerst-laten-reageren',
      beschrijving: 'De afwijzing steunt op gegevens die afwijken: de ouder mag eerst reageren (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(ouderEerstLatenReageren)) },
      klaar: (pagina) => pagina.getByRole('form', { name: 'Om een reactie vragen' }),
    },
    {
      naam: 'reactie-afwachten',
      beschrijving: 'De ouder kan nog reageren: de vraag, en het formulier om de reactie vast te leggen (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(reactieVanDeOuderAfwachten)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Reactie vastleggen' }),
    },
    {
      naam: 'reactie-brief',
      beschrijving: 'Per post: de vraag om een reactie om af te drukken; pas daarna telt ze (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(vraagAanDeOuderNogNietOpDePost)), [REACTIEBRIEF]: ok(jeugdreactiebrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'U kunt reageren voordat wij beslissen' }),
    },
    {
      naam: 'afwijzing-brief',
      beschrijving: 'De brief met een afwijzing om af te drukken (R-093)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenJeugdafwijzing)), [BRIEF]: ok(jeugdafwijzingsbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Brief afdrukken' }),
    },
    {
      naam: 'afwijzing-bekendgemaakt',
      beschrijving: 'Een bekendgemaakte afwijzing: de gronden om te lezen, zonder aanbieder (R-093)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(bekendgemaakteJeugdafwijzing)) },
      klaar: (pagina) => pagina.getByText(/^Wij wijzen uw aanvraag van/),
    },
    {
      naam: 'aanvulling-afwachten',
      beschrijving: 'De gemeente wacht op de ouder: de termijn staat stil, en vastleggen wat er binnenkomt (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(aanvullingVanDeOuderAfwachten)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Aanvulling vastleggen' }),
    },
    {
      naam: 'aanvulling-brief',
      beschrijving: 'Per post: de vraag om een aanvulling om af te drukken; pas daarna telt ze (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(aanvulbriefNogNietOpDePost)), [AANVULBRIEF]: ok(jeugdaanvulbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Wij hebben nog iets van u nodig' }),
    },
    {
      naam: 'aanvulling-opnieuw-vragen',
      beschrijving: 'De brief ging niet op tijd open: de ouder kreeg de vraag niet, en vragen kan opnieuw (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(aanvulbriefNooitGeopend)) },
      handeling: async (pagina) => {
        const vragen = pagina.getByLabel('Wat ontbreekt er?');
        if (!(await vragen.isVisible()))
          await pagina.getByText('Om een aanvulling van de aanvraag vragen', { exact: true }).click();
      },
      klaar: (pagina) => pagina.getByLabel('Wat ontbreekt er?'),
    },
    {
      naam: 'niet-behandelen',
      beschrijving: 'De aanvulling kwam niet op tijd: nu kan de consulent ook kiezen voor niet behandelen (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(aanvullingVanDeOuderNietOpTijd)) },
      handeling: (pagina) => pagina.getByRole('radio', { name: 'Niet behandelen' }).check(),
      klaar: (pagina) => pagina.getByLabel('Motivering'),
    },
    {
      naam: 'niet-behandelen-bekendgemaakt',
      beschrijving: 'Het besluit om de aanvraag niet te behandelen is bekendgemaakt: wat er ontbrak (R-094)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(bekendgemaaktNietBehandelen)) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Aanvulling van de aanvraag' }),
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
      naam: 'zaak-gesloten',
      beschrijving: 'De zaak is gesloten: er komt geen besluit, tenzij ze weer opengaat (R-096)',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(geslotenJeugdbesluit)) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' }),
    },
    {
      naam: 'na-verwijzing-leeg',
      beschrijving:
        'Na een verwijzing (R-114): het concept begint met wat de aanbieder vroeg, en eerst de toets en het gezag',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(leegBesluitNaVerwijzing)) },
      klaar: (pagina) => pagina.getByText('Wat de aanbieder vroeg', { exact: true }),
    },
    {
      naam: 'na-verwijzing-concept',
      beschrijving: 'Alles ingevuld: aanbieden kan, met de keuze welke ouder meegaat naar de aanbieder',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(conceptNaVerwijzing)) },
      klaar: (pagina) => pagina.getByLabel(/^Welke ouder gaat als gezagsdrager mee/),
    },
    {
      naam: 'na-verwijzing-brief',
      beschrijving:
        'Vastgesteld: een brief per ouder met gezag, hier die aan Olga. Er staat niet in dat er nog een ouder is',
      adres: ADRES,
      bff: {
        [BESLUIT]: ok(jeugdbesluitMetKop(teVersturenNaVerwijzing)),
        [BRIEF_AAN_OLGA]: ok(briefNaVerwijzing),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen aan Olga Synthetisch' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Besluit over jeugdhulp voor uw kind' }),
    },
    {
      naam: 'na-verwijzing-bekendgemaakt',
      beschrijving: 'Toegekend is minder dan gevraagd: in het besluit staat wat de aanbieder vroeg',
      adres: ADRES,
      bff: { [BESLUIT]: ok(jeugdbesluitMetKop(bekendgemaaktNaVerwijzing)) },
      klaar: (pagina) => pagina.getByText('De aanbieder vroeg om 2 uur per week.'),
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
