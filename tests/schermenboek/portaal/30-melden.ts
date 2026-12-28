import type { Page } from 'playwright';
import { kees } from '../../../apps/portaal/src/voorbeelden/eigen-gegevens.ts';
import { inwoner } from '../../../apps/portaal/src/voorbeelden/ik.ts';
import { kennisgeving } from '../../../apps/portaal/src/voorbeelden/kennisgeving.ts';
import { nietGevonden, ok, type Scherm } from '../scherm.ts';

// Melden in drie stappen (R-008): de eigen gegevens uit de (gesimuleerde) BRP, niet te wijzigen; de hulpvraag; nakijken
// en versturen. De ontvangstbevestiging na het versturen is een eigen scherm.
const GEGEVENS = 'GET /api/portaal/mijn-gegevens';
const MELDEN = 'POST /api/portaal/meldingen';
const VOORKEUR = 'GET /api/portaal/kennisgeving';

async function naarNakijken(pagina: Page): Promise<void> {
  await pagina.getByRole('button', { name: 'Volgende stap' }).click();
  await pagina
    .getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' })
    .fill('Synthetisch: hulp bij het huishouden');
  await pagina.getByRole('button', { name: 'Volgende stap' }).click();
}

async function metEmailadres(pagina: Page, emailadres: string): Promise<void> {
  await naarNakijken(pagina);
  await pagina.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via dit portaal' }).check();
  await pagina.getByRole('textbox', { name: 'E-mailadres (niet verplicht)' }).fill(emailadres);
}

export const scherm: Scherm = {
  titel: 'Melden',
  wie: inwoner,
  toestanden: [
    {
      naam: 'stap-1',
      beschrijving: 'Stap 1: uw gegevens',
      adres: '/melden',
      bff: { [GEGEVENS]: ok(kees), [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByText(`${kees.voornamen} ${kees.achternaam}`),
    },
    {
      naam: 'niet-in-de-brp',
      beschrijving: 'Stap 1: de BRP kent de inwoner niet; melden via het portaal kan dan niet',
      adres: '/melden',
      bff: { [GEGEVENS]: nietGevonden, [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden in de Basisregistratie Personen/),
    },
    {
      naam: 'gegevens-fout',
      beschrijving: 'Stap 1: de gegevens konden niet worden opgehaald',
      adres: '/melden',
      bff: { [GEGEVENS]: { status: 500 }, [VOORKEUR]: ok(kennisgeving) },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw gegevens konden niet worden opgehaald/),
    },
    {
      naam: 'hulpvraag-leeg',
      beschrijving: 'Stap 2: verder zonder hulpvraag geeft een fout bij het veld',
      adres: '/melden',
      bff: { [GEGEVENS]: ok(kees), [VOORKEUR]: ok(kennisgeving) },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Volgende stap' }).click();
        await pagina.getByRole('button', { name: 'Volgende stap' }).click();
      },
      klaar: (pagina) => pagina.getByText('Beschrijf waar u hulp bij nodig heeft.'),
    },
    {
      naam: 'nakijken',
      beschrijving: 'Stap 3: nakijken, met de keuze voor berichten via het portaal',
      adres: '/melden',
      bff: { [GEGEVENS]: ok(kees), [VOORKEUR]: ok(kennisgeving) },
      handeling: naarNakijken,
      klaar: (pagina) => pagina.getByRole('button', { name: 'Melding versturen' }),
    },
    {
      naam: 'emailadres',
      beschrijving:
        'Stap 3: wie nog niets koos voor de mail, krijgt bij het vakje de vraag naar een e-mailadres (R-021)',
      adres: '/melden',
      bff: { [GEGEVENS]: ok(kees), [VOORKEUR]: nietGevonden },
      handeling: (pagina) => metEmailadres(pagina, 'kees.dehoop@example.org'),
      klaar: (pagina) => pagina.getByRole('textbox', { name: 'E-mailadres (niet verplicht)' }),
    },
    {
      naam: 'emailadres-ongeldig',
      beschrijving: 'Stap 3: geen geldig e-mailadres (422); de fout staat bij het veld en er is niets verstuurd',
      adres: '/melden',
      bff: {
        [GEGEVENS]: ok(kees),
        [VOORKEUR]: nietGevonden,
        [MELDEN]: { status: 422, lichaam: { reden: 'geen geldig e-mailadres' } },
      },
      async handeling(pagina) {
        await metEmailadres(pagina, 'kees.dehoop@');
        await pagina.getByRole('button', { name: 'Melding versturen' }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul een geldig e-mailadres in, of laat het veld leeg.'),
    },
    {
      naam: 'versturen-fout',
      beschrijving: 'Stap 3: de melding kon niet worden verstuurd',
      adres: '/melden',
      bff: { [GEGEVENS]: ok(kees), [VOORKEUR]: ok(kennisgeving), [MELDEN]: { status: 500 } },
      async handeling(pagina) {
        await naarNakijken(pagina);
        await pagina.getByRole('button', { name: 'Melding versturen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/Uw melding kon niet worden verstuurd/),
    },
    {
      naam: 'sessie-verlopen',
      beschrijving: 'De sessie verliep tijdens het invullen (401): bovenaan, zoals op elke pagina, hoe u verder kunt',
      adres: '/melden',
      bff: { [GEGEVENS]: ok(kees), [VOORKEUR]: ok(kennisgeving), [MELDEN]: { status: 401 } },
      async handeling(pagina) {
        await naarNakijken(pagina);
        await pagina.getByRole('button', { name: 'Melding versturen' }).click();
        await pagina.getByText(/^Uw sessie is verlopen/).waitFor();
        // De melding blijft in beeld bij het schuiven; bovenaan staat zij in het beeld niet over de tekst.
        await pagina.evaluate('window.scrollTo(0, 0)');
        await pagina.waitForFunction('window.scrollY === 0');
      },
      klaar: (pagina) => pagina.getByText(/^Uw sessie is verlopen/),
    },
    {
      naam: 'versturen-bezet',
      beschrijving: 'Stap 3: even bezet (503); niets verstuurd, de invoer blijft staan (ADR-0033)',
      adres: '/melden',
      bff: {
        [GEGEVENS]: ok(kees),
        [VOORKEUR]: ok(kennisgeving),
        [MELDEN]: { status: 503, headers: { 'retry-after': '2' } },
      },
      async handeling(pagina) {
        await naarNakijken(pagina);
        await pagina.getByRole('button', { name: 'Melding versturen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Het portaal is even bezet/),
    },
    {
      naam: 'al-ontvangen',
      beschrijving: 'Stap 3: de eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046)',
      adres: '/melden',
      bff: {
        [GEGEVENS]: ok(kees),
        [VOORKEUR]: ok(kennisgeving),
        [MELDEN]: { status: 409, lichaam: { reden: 'al ontvangen' } },
      },
      async handeling(pagina) {
        await naarNakijken(pagina);
        await pagina.getByRole('button', { name: 'Melding versturen' }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Uw melding was al ontvangen/),
    },
  ],
};
