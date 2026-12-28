import type { Page } from 'playwright';
import { kees } from '../../../apps/werkplek/src/voorbeelden/client.ts';
import {
  fotoVanDeConsulent,
  medischAdvies,
  offerte,
  offerteMetBewaring,
  persoonlijkPlan,
} from '../../../apps/werkplek/src/voorbeelden/documenten.ts';
import { consulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { inOnderzoek, zaakAfgerond } from '../../../apps/werkplek/src/voorbeelden/zaakkop.ts';
import { nietGevonden, ok, PEILDATUM, type Scherm } from '../scherm.ts';

// De documenten bij een melding (W5; R-018, R-020): de lijst, vrijgeven met een bevestiging en toevoegen. De
// voorbeelden zijn die van de componenttests; het bestand is synthetisch (de eerste bytes van een PNG).
const id = offerte.melding;
const adres = (melding = id) => `/meldingen/${melding}/documenten?peildatum=${PEILDATUM}`;
const lijst = `GET /api/meldingen/${id}/documenten`;
const toevoegen = `POST /api/meldingen/${id}/documenten`;
const vrijgeven = `POST /api/meldingen/${id}/documenten/${offerte.id}/vrijgeven`;
const drie = ok({
  zaaknummer: '2026-000001',
  cliënt: kees,
  zaakkop: inOnderzoek,
  documenten: [offerte, medischAdvies, persoonlijkPlan],
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

/** Vult het formulier in zoals een consulent dat doet. */
async function vulIn(pagina: Page): Promise<void> {
  await pagina.getByLabel('Bestand').setInputFiles({ name: 'drempel.png', mimeType: 'image/png', buffer: PNG });
  await pagina.getByRole('group', { name: 'Soort' }).getByLabel('Overig').check();
  await pagina.getByRole('group', { name: 'Herkomst' }).getByLabel('Consulent').check();
  await pagina.getByLabel('Omschrijving van het document').fill(fotoVanDeConsulent.onderwerp);
}

const knopVrijgeven = (pagina: Page) => pagina.getByRole('button', { name: `Vrijgeven: ${offerte.onderwerp}` });

export const scherm: Scherm = {
  titel: 'Documenten',
  wie: consulent,
  toestanden: [
    {
      naam: 'drie-documenten',
      beschrijving: 'Een offerte, een vrijgegeven medisch advies en het persoonlijk plan van de inwoner',
      adres: adres(),
      bff: { [lijst]: drie },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Documenten bij melding 2026-000001' }),
    },
    {
      naam: 'met-bewaring',
      beschrijving:
        'Bij een afgehandelde zaak: de documenten volgen de zaak, met de categorie, de grondslag en de vroegste dag van vernietigen (R-034)',
      adres: adres(),
      bff: {
        [lijst]: ok({
          zaaknummer: '2026-000001',
          cliënt: kees,
          zaakkop: zaakAfgerond,
          documenten: [offerteMetBewaring, { ...medischAdvies, bewaring: offerteMetBewaring.bewaring }],
        }),
      },
      klaar: (pagina) => pagina.getByText('8.1.1 Wmo-voorziening verstrekt'),
    },
    {
      naam: 'leeg',
      beschrijving: 'Nog geen documenten, met het formulier',
      adres: adres(),
      bff: { [lijst]: ok({ zaaknummer: '2026-000001', cliënt: kees, zaakkop: inOnderzoek, documenten: [] }) },
      klaar: (pagina) => pagina.getByText('Er zijn nog geen documenten bij deze melding.'),
    },
    {
      naam: 'vrijgeven-bevestigen',
      beschrijving: 'Vrijgeven aan de inwoner: eerst een bevestiging, omdat het niet terug kan',
      adres: adres(),
      bff: { [lijst]: drie },
      handeling: (pagina) => knopVrijgeven(pagina).click(),
      klaar: (pagina) => pagina.getByRole('region', { name: 'Vrijgeven aan de inwoner' }),
    },
    {
      naam: 'vrijgegeven',
      beschrijving: 'Na het vrijgeven ziet de inwoner de offerte',
      adres: adres(),
      bff: { [lijst]: drie, [vrijgeven]: ok({ ...offerte, zichtbaarVoorDeInwoner: 'ja' }) },
      handeling: async (pagina) => {
        await knopVrijgeven(pagina).click();
        await pagina.getByRole('button', { name: 'Ja, vrijgeven' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText('is vrijgegeven aan de inwoner'),
    },
    {
      naam: 'toegevoegd',
      beschrijving: 'Na het toevoegen van een foto: in de lijst, nog niet zichtbaar voor de inwoner',
      adres: adres(),
      bff: {
        [lijst]: ok({ zaaknummer: '2026-000001', cliënt: kees, zaakkop: inOnderzoek, documenten: [offerte] }),
        [toevoegen]: { status: 201, lichaam: fotoVanDeConsulent },
      },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Document toevoegen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText('is toegevoegd'),
    },
    {
      naam: 'formulier-onvolledig',
      beschrijving: 'Toevoegen zonder iets in te vullen: per veld wat er ontbreekt',
      adres: adres(),
      bff: { [lijst]: ok({ zaaknummer: '2026-000001', cliënt: kees, zaakkop: inOnderzoek, documenten: [offerte] }) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Document toevoegen' }).click(),
      klaar: (pagina) => pagina.getByText('Kies een bestand.'),
    },
    {
      naam: 'geweigerd-type',
      beschrijving: 'De API herkent het bestand niet als PDF, JPEG of PNG',
      adres: adres(),
      bff: {
        [lijst]: ok({ zaaknummer: '2026-000001', cliënt: kees, zaakkop: inOnderzoek, documenten: [offerte] }),
        [toevoegen]: {
          status: 422,
          lichaam: { message: 'Ongeldige invoer: alleen PDF, JPEG of PNG', reden: 'alleen PDF, JPEG of PNG' },
        },
      },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Document toevoegen' }).click();
      },
      klaar: (pagina) => pagina.getByText('De inhoud van dit bestand is geen PDF, JPEG of PNG.'),
    },
    {
      naam: 'toevoegen-even-bezet',
      beschrijving: 'Toevoegen terwijl de melding even bezet is (503): niet toegevoegd, met wanneer opnieuw',
      adres: adres(),
      bff: {
        [lijst]: ok({ zaaknummer: '2026-000001', cliënt: kees, zaakkop: inOnderzoek, documenten: [offerte] }),
        [toevoegen]: { status: 503, headers: { 'Retry-After': '2' } },
      },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Document toevoegen' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^De melding is even bezet. Het document is niet toegevoegd/),
    },
    {
      naam: 'toevoegen-al-ontvangen',
      beschrijving: 'De eerste poging kwam aan, en daarna veranderde de consulent nog iets (409, ADR-0046)',
      adres: adres(),
      bff: {
        [lijst]: ok({ zaaknummer: '2026-000001', cliënt: kees, zaakkop: inOnderzoek, documenten: [offerte] }),
        [toevoegen]: { status: 409, lichaam: { reden: 'al ontvangen' } },
      },
      handeling: async (pagina) => {
        await vulIn(pagina);
        await pagina.getByRole('button', { name: 'Document toevoegen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Je vorige document was al toegevoegd/),
    },
    {
      naam: 'vrijgeven-even-bezet',
      beschrijving: 'Vrijgeven terwijl de melding even bezet is (503): niet vrijgegeven, met wanneer opnieuw',
      adres: adres(),
      bff: { [lijst]: drie, [vrijgeven]: { status: 503, headers: { 'Retry-After': '2' } } },
      handeling: async (pagina) => {
        await knopVrijgeven(pagina).click();
        await pagina.getByRole('button', { name: 'Ja, vrijgeven' }).click();
      },
      klaar: (pagina) => pagina.getByText(/^De melding is even bezet. Het document is niet vrijgegeven/),
    },
    {
      naam: 'fout',
      beschrijving: 'De documenten konden niet worden opgehaald',
      adres: adres(),
      bff: { [lijst]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/konden niet worden opgehaald/),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet gevonden of niet aan jou toegewezen',
      adres: adres('M-99'),
      bff: { 'GET /api/meldingen/M-99/documenten': nietGevonden },
      klaar: (pagina) => pagina.getByRole('alert'),
    },
  ],
};
