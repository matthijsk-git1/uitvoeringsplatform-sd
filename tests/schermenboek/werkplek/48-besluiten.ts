import type { Page } from 'playwright';
import {
  bekendgemaaktBinnenTermijn,
  vastgesteldVoorDePost,
} from '../../../apps/werkplek/src/voorbeelden/bekendgemaakt.ts';
import {
  afwijzingMetReactie,
  besluitMetCorrectieverzoek,
  besluitWachtOpToets,
  besluitWachtOpVaststellen,
  nietBehandelenWachtOpVaststellen,
  besluitZonderAanbod,
  besluitZonderInstemming,
  besluitZonderVerslag,
  vaststellenMetCorrectieverzoek,
} from '../../../apps/werkplek/src/voorbeelden/besluit.ts';
import { besluiten, geenBesluiten, metOnbekendeDatum } from '../../../apps/werkplek/src/voorbeelden/besluiten.ts';
import { besluitvormer, toetser, toetserEnBesluitvormer } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Besluiten (PL6): wat wacht op de toets of op vaststellen, één zaak met de aanvraag, het verstrekte verslag en het
// concept, toetsen (R-029) en vaststellen en bekendmaken (R-030). De voorbeelden zijn die van de componenttests.
const LIJST = 'GET /api/besluiten';
const ZAAK = 'GET /api/besluiten/A-6';
const GOEDKEUREN = 'POST /api/besluiten/A-6/goedkeuren';
const TERUGSTUREN = 'POST /api/besluiten/A-6/terugsturen';
const VASTSTELLEN = 'POST /api/besluiten/A-6/vaststellen';
const zaak = '/besluiten/A-6';

const goedkeuren = (pagina: Page) => pagina.getByRole('button', { name: 'Goedkeuren' }).click();

async function stuurTerug(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Terugsturen' }).click();
  await pagina.getByLabel('Reden van het terugsturen').fill('Synthetisch: de omvang is niet gemotiveerd.');
  await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
}

async function stelVast(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }).click();
  await pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }).click();
}

export const scherm: Scherm = {
  titel: 'Besluiten',
  wie: toetserEnBesluitvormer,
  toestanden: [
    {
      naam: 'lijst',
      beschrijving: 'Toetser en besluitvormer: wat wacht op de toets en op vaststellen, zonder inhoud',
      adres: '/besluiten',
      bff: { [LIJST]: ok(besluiten) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Besluiten/ }),
    },
    {
      naam: 'lijst-met-onbekende-datum',
      beschrijving: 'Een uiterste beslisdatum die niet te bepalen is: "onbekend", onderaan (#505)',
      adres: '/besluiten',
      bff: { [LIJST]: ok(metOnbekendeDatum) },
      klaar: (pagina) => pagina.getByText('onbekend'),
    },
    {
      naam: 'lijst-leeg',
      beschrijving: 'Er wacht niets; een besluitvormer zonder de rol toetser ziet het doel besluit nemen',
      wie: besluitvormer,
      adres: '/besluiten',
      bff: { [LIJST]: ok(geenBesluiten) },
      klaar: (pagina) => pagina.getByText('Er wacht nu geen conceptbeschikking op jou.'),
    },
    {
      naam: 'lijst-fout',
      beschrijving: 'De besluiten konden niet worden opgehaald',
      adres: '/besluiten',
      bff: { [LIJST]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
    {
      naam: 'toetsen',
      beschrijving: 'Eén zaak die op de toets wacht: de aanvraag, het verslag, de vaste delen en het concept',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpToets) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Goedkeuren' }),
    },
    {
      naam: 'open-correctieverzoek',
      beschrijving: 'De inwoner vroeg om een correctie van het verslag en die is nog niet afgehandeld (R-029, AUD-022)',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitMetCorrectieverzoek) },
      klaar: (pagina) => pagina.getByText(/^Er staat nog 1 correctieverzoek van de inwoner/),
    },
    {
      naam: 'goedgekeurd',
      beschrijving: 'Na het goedkeuren: de zaak wacht op vaststellen',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpToets), [GOEDKEUREN]: ok(besluitWachtOpVaststellen) },
      handeling: goedkeuren,
      klaar: (pagina) => pagina.getByRole('status').getByText(/is goedgekeurd/),
    },
    {
      naam: 'eigen-zaak',
      beschrijving: 'Goedkeuren van een beschikking die je zelf voorbereidde (422): een ander toetst haar',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpToets), [GOEDKEUREN]: { status: 422, lichaam: { reden: 'eigen zaak' } } },
      handeling: goedkeuren,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/zelf voorbereid/),
    },
    {
      naam: 'terugsturen',
      beschrijving: 'Terugsturen: het veld voor de reden',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpToets) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Terugsturen' }).click(),
      klaar: (pagina) => pagina.getByLabel('Reden van het terugsturen'),
    },
    {
      naam: 'terugsturen-zonder-reden',
      beschrijving: 'Terugsturen zonder reden: een fout bij het veld',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpToets) },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Terugsturen' }).click();
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Vul een reden in/),
    },
    {
      naam: 'teruggestuurd',
      beschrijving: 'Na het terugsturen: een bevestiging; de beslistermijn loopt door',
      wie: toetser,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpToets), [TERUGSTUREN]: ok({ ...besluitWachtOpToets, stand: 'teruggestuurd' }) },
      handeling: stuurTerug,
      klaar: (pagina) => pagina.getByRole('status').getByText(/is teruggestuurd naar de consulent/),
    },
    {
      naam: 'vaststellen',
      beschrijving: 'Eén zaak die op vaststellen wacht, voor de besluitvormer',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpVaststellen) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }),
    },
    {
      naam: 'afwijzing',
      beschrijving: 'Een afwijzing die op vaststellen wacht: de gronden, en wat de inwoner antwoordde (R-088, R-089)',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(afwijzingMetReactie) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Reactie van de inwoner' }),
    },
    {
      naam: 'niet-behandelen',
      beschrijving: 'Niet behandelen wacht op vaststellen: wat er ontbreekt, en tot wanneer het nog kan (R-090)',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(nietBehandelenWachtOpVaststellen) },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Aanvulling van de aanvraag' }),
    },
    {
      naam: 'vaststellen-bevestigen',
      beschrijving: 'De vraag of je het zeker weet: vaststellen en bekendmaken kan niet terug',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpVaststellen) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }),
    },
    {
      naam: 'vaststellen-met-correctieverzoek',
      beschrijving: 'De vraag vóór het vaststellen noemt ook een open correctieverzoek; vaststellen kan wel (R-030)',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(vaststellenMetCorrectieverzoek) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }),
    },
    {
      naam: 'bekendgemaakt',
      beschrijving: 'Na het vaststellen: de dagtekening en of het binnen de beslistermijn was',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitWachtOpVaststellen), [VASTSTELLEN]: ok(bekendgemaaktBinnenTermijn) },
      handeling: stelVast,
      klaar: (pagina) => pagina.getByRole('region', { name: 'Bekendgemaakt' }),
    },
    {
      naam: 'verslag-veranderd',
      beschrijving: 'Vaststellen geweigerd (409): er is intussen een nieuwe versie van het verslag (R-030)',
      wie: besluitvormer,
      adres: zaak,
      bff: {
        [ZAAK]: ok(besluitWachtOpVaststellen),
        [VASTSTELLEN]: { status: 409, lichaam: { reden: 'verslag veranderd' } },
      },
      handeling: stelVast,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Er is een nieuwe versie van het verslag/),
    },
    {
      naam: 'zonder-instemming',
      beschrijving: 'De inwoner stemde niet in met het portaal: vaststellen, en daarna verstuurt de consulent per post',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitZonderInstemming) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Vaststellen', exact: true }),
    },
    {
      naam: 'vastgesteld-voor-de-post',
      beschrijving: 'Vastgesteld, en nog niet bekendgemaakt: de brief moet nog op de post (R-030)',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitZonderInstemming), [VASTSTELLEN]: ok(vastgesteldVoorDePost) },
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Vaststellen', exact: true }).click();
        await pagina.getByRole('button', { name: 'Ja, vaststellen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('region', { name: 'Vastgesteld', exact: true }),
    },
    {
      naam: 'aanbod-veranderd',
      beschrijving:
        'Vaststellen geweigerd (409): de gemeente koos intussen een andere aanbieder of een ander product (R-030)',
      wie: besluitvormer,
      adres: zaak,
      bff: {
        [ZAAK]: ok(besluitWachtOpVaststellen),
        [VASTSTELLEN]: { status: 409, lichaam: { reden: 'aanbod veranderd' } },
      },
      handeling: stelVast,
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^De gemeente wijzigde na het aanbieden de aanbieder/),
    },
    {
      naam: 'zonder-aanbieder',
      beschrijving: 'De gemeente koos nog geen aanbieder en product voor deze voorziening (R-031)',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitZonderAanbod) },
      klaar: (pagina) => pagina.getByText(/nog geen aanbieder en product/),
    },
    {
      naam: 'zonder-verslag',
      beschrijving: 'Een zaak zonder verstrekt verslag',
      wie: besluitvormer,
      adres: zaak,
      bff: { [ZAAK]: ok(besluitZonderVerslag) },
      klaar: (pagina) => pagina.getByText('Er is geen verstrekt verslag bij deze melding.'),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'De zaak is niet gevonden, of wacht niet (meer) op jouw rol (404)',
      adres: zaak,
      bff: { [ZAAK]: nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
