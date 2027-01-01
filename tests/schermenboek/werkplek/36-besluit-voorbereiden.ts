import type { Page } from 'playwright';
import {
  aanbiedingVervallen,
  aanvullingAfwachten,
  aanvullingAfwachtenPerPost,
  aanvullingNietOpTijd,
  afwijzing,
  afwijzingBekendgemaakt,
  aanvraagPerPost,
  bekendgemaakt,
  bekendgemaaktNaAfkeur,
  bekendgemaaktUitkomstOnbekend,
  bekendgemaaktNietViaBerichtenverkeer,
  conceptOnvolledig,
  conceptVolledig,
  eerstLatenReageren,
  geslotenAanvraag,
  ingetrokken,
  ingetrokkenPerPost,
  nietBehandelen,
  nietBehandelenBekendgemaakt,
  perPostVerstuurd,
  reactieAfwachten,
  reactieAfwachtenPerPost,
  teruggestuurd,
  vastgesteldTeVersturen,
  vervallenDoorAanbod,
  vervallenDoorInrichting,
  vervallenDoorProduct,
  wachtOpToets,
  wachtOpVaststellen,
  zonderAanvraag,
  zonderConcept,
  zonderEinddatum,
  zonderMandaat,
  zonderToets,
} from '../../../apps/werkplek/src/voorbeelden/beschikking.ts';
import {
  afwijzingsBrief,
  beschikkingBrief,
  nietBehandelenBrief,
} from '../../../apps/werkplek/src/voorbeelden/beschikking-brief.ts';
import { aanvulbrief } from '../../../apps/werkplek/src/voorbeelden/aanvulbrief.ts';
import { intrekkingsbrief } from '../../../apps/werkplek/src/voorbeelden/intrekkingsbrief.ts';
import { reactiebrief } from '../../../apps/werkplek/src/voorbeelden/reactiebrief.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { type Antwoord, nietGevonden, ok, type Scherm } from '../scherm.ts';
import { beschikkingMetKop } from '../koppen.ts';

// Besluit voorbereiden (W6): een aanvraag registreren die niet via het portaal kwam (R-025), en de conceptbeschikking
// invullen en aanbieden (R-028). De voorbeelden zijn die van de componenttests.
const adres = '/meldingen/M-6/besluit';
const BESCHIKKING = 'GET /api/meldingen/M-6/beschikking';
const REGISTREREN = 'POST /api/meldingen/M-6/aanvraag';
const OPSLAAN = 'PUT /api/meldingen/M-6/beschikking/concept';
const AANBIEDEN = 'POST /api/meldingen/M-6/beschikking/aanbieden';
const BRIEF = 'POST /api/meldingen/M-6/beschikking/brief';
const REACTIEBRIEF = 'POST /api/meldingen/M-6/beschikking/reactieverzoek/brief';
const AANVULBRIEF = 'POST /api/meldingen/M-6/beschikking/aanvulverzoek/brief';
const INTREKKINGSBRIEF = 'POST /api/meldingen/M-6/aanvraag/intrekking/brief';

async function registreer(pagina: Page): Promise<void> {
  await pagina.getByRole('radio', { name: 'hulp bij het huishouden' }).check();
  await pagina.getByRole('radio', { name: 'Per post' }).check();
  await pagina.getByLabel('Dag van ontvangst').fill('2026-11-17');
  await pagina.getByRole('button', { name: 'Aanvraag registreren' }).click();
}

const registreren = (antwoord: Antwoord) => ({
  [BESCHIKKING]: ok(beschikkingMetKop(zonderAanvraag)),
  [REGISTREREN]: antwoord,
});
const aanbieden = (pagina: Page) => pagina.getByRole('button', { name: 'Aanbieden voor de toets' }).click();

export const scherm: Scherm = {
  titel: 'Besluit voorbereiden',
  wie: consulent,
  toestanden: [
    {
      naam: 'zonder-aanvraag',
      beschrijving: 'Nog geen aanvraag: het formulier om een aanvraag per post, e-mail of balie te registreren',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderAanvraag)) },
      klaar: (pagina) => pagina.getByRole('group', { name: /^Voorziening/ }),
    },
    {
      naam: 'registreren-zonder-invoer',
      beschrijving: 'Registreren zonder invoer: een fout per veld',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderAanvraag)) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Aanvraag registreren' }).click(),
      klaar: (pagina) => pagina.getByText('Vul de dag van ontvangst in.'),
    },
    {
      naam: 'geregistreerd',
      beschrijving: 'Na het registreren: de aanvraag met de uiterste beslisdatum, en een leeg concept',
      adres,
      bff: {
        [BESCHIKKING]: (eerder) =>
          ok(beschikkingMetKop(eerder.includes(REGISTREREN) ? aanvraagPerPost : zonderAanvraag)),
        [REGISTREREN]: { status: 201, lichaam: { id: 'A-6', melding: 'M-6', bevestiging: {} } },
      },
      handeling: registreer,
      klaar: (pagina) => pagina.getByRole('status').getByText(/De aanvraag is geregistreerd/),
    },
    {
      naam: 'registreren-in-de-toekomst',
      beschrijving: 'De API weigert (422): de dag van ontvangst ligt in de toekomst',
      adres,
      bff: registreren({ status: 422, lichaam: { reden: 'dag van ontvangst in de toekomst' } }),
      handeling: registreer,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/ligt in de toekomst/),
    },
    {
      naam: 'registreren-nog-niet-mogelijk',
      beschrijving: 'De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016)',
      adres,
      bff: registreren({ status: 422, lichaam: { reden: 'aanvragen nog niet mogelijk' } }),
      handeling: registreer,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Een aanvraag kan nog niet/),
    },
    {
      naam: 'registreren-bezet',
      beschrijving: 'De melding is even bezet (503): niet geregistreerd',
      adres,
      bff: registreren({ status: 503, headers: { 'Retry-After': '2' } }),
      handeling: registreer,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De aanvraag is niet geregistreerd/),
    },
    {
      naam: 'zonder-concept',
      beschrijving: 'Een aanvraag via het portaal, nog geen concept: de vaste delen, en eerst de keuze (R-088)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderConcept)) },
      klaar: (pagina) => pagina.getByText('Er is nog geen concept opgeslagen.'),
    },
    {
      naam: 'concept-onvolledig',
      beschrijving: 'Een opgeslagen concept waarin nog iets ontbreekt',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptOnvolledig)) },
      klaar: (pagina) => pagina.getByText(/^Nog niet ingevuld: de einddatum/),
    },
    {
      naam: 'opgeslagen',
      beschrijving: 'Na het opslaan: een bevestiging en de nieuwe versie',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptOnvolledig)), [OPSLAAN]: ok(conceptVolledig) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Concept opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText('Het concept is opgeslagen.'),
    },
    {
      naam: 'sessie-verlopen',
      beschrijving:
        'De sessie verliep tijdens het schrijven (401): de tekst blijft staan, met bovenaan hoe je verder kunt',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptOnvolledig)), [OPSLAAN]: { status: 401 } },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Concept opslaan' }).click(),
      klaar: (pagina) =>
        pagina.getByRole('alert').getByText(/^Je sessie is verlopen\. Het concept is niet opgeslagen\./),
    },
    {
      naam: 'opslaan-geweigerd',
      beschrijving: 'De API weigert het opslaan (422): de einddatum ligt vóór de ingangsdatum',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)),
        [OPSLAAN]: { status: 422, lichaam: { reden: 'einddatum voor de ingangsdatum' } },
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Concept opslaan' }).click(),
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De einddatum ligt vóór de ingangsdatum/),
    },
    {
      naam: 'ingangsdatum-voor-2015',
      beschrijving: 'Een typefout in het jaartal (422): de uitleg staat bij het veld',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)),
        [OPSLAAN]: { status: 422, lichaam: { reden: 'ingangsdatum voor 2015' } },
      },
      async handeling(pagina) {
        await pagina.getByLabel('Ingangsdatum').fill('0027-12-07');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/De ingangsdatum ligt vóór 2015/),
    },
    {
      naam: 'aanbieden-onvolledig',
      beschrijving: 'Aanbieden terwijl een verplicht deel ontbreekt (422): wat ontbreekt',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptOnvolledig)),
        [AANBIEDEN]: { status: 422, lichaam: { reden: 'onvolledig', ontbreekt: ['einddatum', 'omvang'] } },
      },
      handeling: aanbieden,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Aanbieden kan nog niet/),
    },
    {
      naam: 'aanbieden-concept-veranderd',
      beschrijving: 'Aanbieden terwijl het concept intussen is veranderd (409)',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)),
        [AANBIEDEN]: { status: 409, lichaam: { reden: 'concept veranderd' } },
      },
      handeling: aanbieden,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Het concept is intussen veranderd/),
    },
    {
      naam: 'aangeboden',
      beschrijving: 'Na het aanbieden: de conceptbeschikking wacht op de toets',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)), [AANBIEDEN]: ok(wachtOpToets) },
      handeling: aanbieden,
      klaar: (pagina) => pagina.getByRole('status').getByText(/aangeboden voor de toets/),
    },
    {
      naam: 'teruggestuurd',
      beschrijving: 'De toetser stuurde terug: de reden bij de stand',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(teruggestuurd)) },
      klaar: (pagina) => pagina.getByText(/^Teruggestuurd na de toets/),
    },
    {
      naam: 'aanbieding-vervallen',
      beschrijving: 'Na het aanbieden kwam er een nieuwe versie van het verslag: opnieuw aanbieden (R-028)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(aanbiedingVervallen)) },
      klaar: (pagina) => pagina.getByText(/^Aanbieding vervallen/),
    },
    {
      naam: 'aanbieding-vervallen-inrichting',
      beschrijving: 'Na het aanbieden wijzigde de gemeente de toets of de ondertekening: opnieuw aanbieden (R-028)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(vervallenDoorInrichting)) },
      klaar: (pagina) => pagina.getByText(/^Aanbieding vervallen/),
    },
    {
      naam: 'aanbieding-vervallen-aanbod',
      beschrijving: 'Na het aanbieden koos de gemeente een andere aanbieder: opnieuw aanbieden (R-028)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(vervallenDoorAanbod)) },
      klaar: (pagina) => pagina.getByText(/^Aanbieding vervallen/),
    },
    {
      naam: 'aanbieding-vervallen-product',
      beschrijving:
        'Na het aanbieden legde de gemeente een laatste dag vast, vóór de ingangsdatum: opnieuw aanbieden (R-028)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(vervallenDoorProduct)) },
      klaar: (pagina) => pagina.getByText(/^Aanbieding vervallen/),
    },
    {
      naam: 'aanbieden-aanbod-veranderd',
      beschrijving: 'Aanbieden terwijl de gemeente intussen een andere aanbieder of een ander product koos (409)',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)),
        [AANBIEDEN]: { status: 409, lichaam: { reden: 'aanbod veranderd' } },
      },
      handeling: aanbieden,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^De gemeente wijzigde intussen de aanbieder/),
    },
    {
      naam: 'aanbieden-verslag-veranderd',
      beschrijving: 'Aanbieden terwijl er intussen een nieuwe versie van het verslag is (409)',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)),
        [AANBIEDEN]: { status: 409, lichaam: { reden: 'verslag veranderd' } },
      },
      handeling: aanbieden,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Er is een nieuwe versie van het verslag/),
    },
    {
      naam: 'aanbieden-bericht-past-niet',
      beschrijving:
        'Aanbieden geweigerd (422): met de gegevens uit de BRP is geen geldig bericht aan de aanbieder te maken',
      adres,
      bff: {
        [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)),
        [AANBIEDEN]: { status: 422, lichaam: { reden: 'bericht niet geldig' } },
      },
      handeling: aanbieden,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/passen niet in het bericht aan de aanbieder/),
    },
    {
      naam: 'wacht-op-vaststellen',
      beschrijving: 'Goedgekeurd bij de toets: wacht op vaststellen',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(wachtOpVaststellen)) },
      klaar: (pagina) => pagina.getByText(/^Goedgekeurd bij de toets/),
    },
    {
      naam: 'zonder-toets',
      beschrijving: 'Een gemeente die niet vooraf toetst: aanbieden om vast te stellen',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderToets)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Aanbieden om vast te stellen' }),
    },
    {
      naam: 'zonder-mandaat',
      beschrijving: 'De functie en het mandaatbesluit zijn voor de gemeente niet ingesteld',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderMandaat)) },
      klaar: (pagina) => pagina.getByText('Houdt het besluit tegen: ondertekening niet ingesteld.'),
    },
    {
      naam: 'zonder-einddatum',
      beschrijving: 'De uiterste beslisdatum is niet te bepalen: "onbekend", met de reden (#505)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderEinddatum)) },
      klaar: (pagina) => pagina.getByText(/feestdagentabel dekt 2010 niet volledig/),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Vastgesteld en bekendgemaakt: alleen lezen',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(bekendgemaakt)) },
      klaar: (pagina) => pagina.getByText('De beschikking is vastgesteld en bekendgemaakt aan de inwoner.'),
    },
    {
      naam: 'nog-te-versturen',
      beschrijving:
        'Vastgesteld voor een inwoner zonder instemming met het portaal: de brief moet nog op de post (R-030)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(vastgesteldTeVersturen)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }),
    },
    {
      naam: 'brief',
      beschrijving: 'De brief om af te drukken, zonder adres; op papier staat alleen de brief',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(vastgesteldTeVersturen)), [BRIEF]: ok(beschikkingBrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Besluit op uw aanvraag' }),
    },
    {
      naam: 'verzending-bevestigen',
      beschrijving: 'De vraag of de brief echt is verstuurd: vastleggen kan niet terug',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(vastgesteldTeVersturen)) },
      handeling: async (pagina) => {
        await pagina.getByLabel('Dag waarop de brief is verstuurd').fill('2026-11-25');
        await pagina.getByRole('button', { name: 'Verzending vastleggen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, de beschikking is verstuurd' }),
    },
    {
      naam: 'per-post-bekendgemaakt',
      beschrijving: 'Per post verstuurd: de dag, en tot wanneer bezwaar kan',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(perPostVerstuurd)) },
      klaar: (pagina) => pagina.getByText(/per post verstuurd op 25 november 2026/),
    },
    {
      naam: 'bekendgemaakt-na-afkeur',
      beschrijving: 'De aanbieder keurde het eerste bericht af; opnieuw verstuurd en goedgekeurd (R-032, R-033)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(bekendgemaaktNaAfkeur)) },
      klaar: (pagina) => pagina.getByText(/Opnieuw verstuurd van/),
    },
    {
      naam: 'bekendgemaakt-uitkomst-onbekend',
      beschrijving: 'Van een poging is niet bekend of het bericht bij de aanbieder aankwam (R-033)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(bekendgemaaktUitkomstOnbekend)) },
      klaar: (pagina) => pagina.getByText(/Het is niet bekend of het toen aankwam/),
    },
    {
      naam: 'bekendgemaakt-niet-via-berichtenverkeer',
      beschrijving: 'Een toewijzing die niet via het berichtenverkeer gaat, met de reden (R-031, OP003)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(bekendgemaaktNietViaBerichtenverkeer)) },
      klaar: (pagina) => pagina.getByText(/gaat niet via het berichtenverkeer/),
    },
    {
      naam: 'zonder-keuze',
      beschrijving: 'Opslaan zonder te kiezen of de gemeente toekent of afwijst: een fout bij de vraag (R-088)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(zonderConcept)) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Concept opslaan' }).click(),
      klaar: (pagina) => pagina.getByText(/^Kies wat de gemeente besluit/),
    },
    {
      naam: 'afwijzen',
      beschrijving: 'Een afwijzing: de gronden met hun artikel, wat er is gevraagd en wanneer (R-088)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(afwijzing)) },
      klaar: (pagina) => pagina.getByLabel('Wat vroeg de gemeente?'),
    },
    {
      naam: 'eerst-laten-reageren',
      beschrijving: 'De afwijzing steunt op gegevens die afwijken: de inwoner mag eerst reageren (R-089)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(eerstLatenReageren)) },
      handeling: (pagina) => pagina.getByLabel('Laatste dag om te reageren').fill('2026-12-02'),
      klaar: (pagina) => pagina.getByText(/dan is de gemeente te laat met beslissen/),
    },
    {
      naam: 'reactie-afwachten',
      beschrijving: 'De inwoner kan nog reageren: de vraag, en het formulier om de reactie vast te leggen (R-089)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(reactieAfwachten)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Reactie vastleggen' }),
    },
    {
      naam: 'reactie-brief',
      beschrijving: 'Zonder instemming met het portaal: de vraag om een reactie om af te drukken (R-089)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(reactieAfwachtenPerPost)), [REACTIEBRIEF]: ok(reactiebrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'U kunt reageren voordat wij beslissen' }),
    },
    {
      naam: 'uitstel-bevestigen',
      beschrijving: 'De inwoner stemde in met uitstel: de dagen, en de vraag met het gevolg (R-089)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)) },
      handeling: async (pagina) => {
        await pagina.getByText('Uitstel met instemming van de inwoner', { exact: true }).click();
        await pagina.getByLabel('Dag waarop de inwoner instemde').fill('2026-11-23');
        await pagina
          .getByRole('group', { name: /^Hoe stemde/ })
          .getByRole('radio', { name: 'Per e-mail' })
          .check();
        await pagina.getByLabel('Eerste dag van het uitstel').fill('2026-11-24');
        await pagina.getByLabel('Laatste dag van het uitstel').fill('2026-11-30');
        await pagina.getByRole('button', { name: 'Uitstel vastleggen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, leg het uitstel vast' }),
    },
    {
      naam: 'afwijzing-bekendgemaakt',
      beschrijving: 'Een bekendgemaakte afwijzing: de gronden, de reactie van de inwoner en het uitstel om te lezen',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(afwijzingBekendgemaakt)) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Reactie van de inwoner' }),
    },
    {
      naam: 'afwijzing-brief',
      beschrijving: 'De brief met een afwijzing om af te drukken (R-088)',
      adres,
      bff: {
        [BESCHIKKING]: ok(
          beschikkingMetKop({ ...vastgesteldTeVersturen, concept: afwijzing.concept, vast: afwijzing.vast }),
        ),
        [BRIEF]: ok(afwijzingsBrief),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Besluit op uw aanvraag' }),
    },
    {
      naam: 'zaak-gesloten',
      beschrijving: 'De zaak is gesloten: er komt geen besluit, tenzij ze weer opengaat (R-092)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(geslotenAanvraag)) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' }),
    },
    {
      naam: 'aanvulling-vragen',
      beschrijving: 'Er ontbreekt iets bij de aanvraag: wat, tot wanneer, en de vraag met het gevolg (R-090)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)) },
      handeling: async (pagina) => {
        await pagina.getByText('Om een aanvulling van de aanvraag vragen', { exact: true }).click();
        await pagina.getByLabel('Wat ontbreekt er?').fill('Synthetisch: een offerte voor de traplift');
        await pagina.getByRole('button', { name: 'Nog iets toevoegen' }).click();
        await pagina.getByLabel('Wat ontbreekt er nog meer? (2)').fill('Synthetisch: toestemming van uw verhuurder');
        await pagina.getByLabel('Laatste dag om aan te vullen').fill('2026-11-26');
        await pagina.getByRole('button', { name: 'Om een aanvulling vragen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vraag om een aanvulling' }),
    },
    {
      naam: 'aanvulling-afwachten',
      beschrijving: 'De gemeente wacht: de beslistermijn staat stil, en vastleggen wat er binnenkomt (R-090)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(aanvullingAfwachten)) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Aanvulling vastleggen' }),
    },
    {
      naam: 'aanvulling-brief',
      beschrijving: 'Zonder instemming met het portaal: de vraag om een aanvulling om af te drukken (R-090)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(aanvullingAfwachtenPerPost)), [AANVULBRIEF]: ok(aanvulbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Wij hebben nog iets van u nodig' }),
    },
    {
      naam: 'niet-behandelen',
      beschrijving: 'De aanvulling kwam niet op tijd: nu kan de consulent ook kiezen voor niet behandelen (R-090)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(aanvullingNietOpTijd)) },
      handeling: (pagina) => pagina.getByRole('radio', { name: 'Niet behandelen' }).check(),
      klaar: (pagina) => pagina.getByText(/In het besluit zet het systeem wat er ontbreekt/),
    },
    {
      naam: 'niet-behandelen-bekendgemaakt',
      beschrijving: 'Het besluit om de aanvraag niet te behandelen is bekendgemaakt: wat er ontbrak, om te lezen',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(nietBehandelenBekendgemaakt)) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Aanvulling van de aanvraag' }),
    },
    {
      naam: 'niet-behandelen-brief',
      beschrijving: 'De brief met het besluit om de aanvraag niet te behandelen, om af te drukken (R-090)',
      adres,
      bff: {
        [BESCHIKKING]: ok(
          beschikkingMetKop({
            ...vastgesteldTeVersturen,
            aanbod: null,
            aanvulling: nietBehandelen.aanvulling,
            concept: nietBehandelen.concept,
            vast: nietBehandelen.vast,
          }),
        ),
        [BRIEF]: ok(nietBehandelenBrief),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Besluit op uw aanvraag' }),
    },
    {
      naam: 'intrekken-bevestigen',
      beschrijving: 'De inwoner trekt de aanvraag in: de dag, de manier en de vraag met het gevolg (R-048)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(conceptVolledig)) },
      handeling: async (pagina) => {
        await pagina.getByText('Aanvraag intrekken', { exact: true }).click();
        await pagina.getByLabel('Dag waarop de inwoner dit liet weten').fill('2026-11-20');
        await pagina.getByRole('radio', { name: 'Per telefoon' }).check();
        await pagina.getByRole('button', { name: 'Intrekken vastleggen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, de aanvraag is ingetrokken' }),
    },
    {
      naam: 'ingetrokken',
      beschrijving: 'De aanvraag is ingetrokken: alleen lezen, zonder beslisdatum (R-048)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(ingetrokken)) },
      klaar: (pagina) => pagina.getByText(/^De aanvraag is ingetrokken op 20 november 2026/),
    },
    {
      naam: 'intrekking-brief',
      beschrijving: 'Zonder instemming met het portaal: de bevestiging van het intrekken om af te drukken (R-048)',
      adres,
      bff: { [BESCHIKKING]: ok(beschikkingMetKop(ingetrokkenPerPost)), [INTREKKINGSBRIEF]: ok(intrekkingsbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Uw aanvraag is ingetrokken' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden of niet aan jou toegewezen (404)',
      adres,
      bff: { [BESCHIKKING]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
    {
      naam: 'fout',
      beschrijving: 'De aanvraag en het besluit konden niet worden opgehaald',
      adres,
      bff: { [BESCHIKKING]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
  ],
};
